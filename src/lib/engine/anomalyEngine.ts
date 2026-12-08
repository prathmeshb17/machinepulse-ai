import type {
  AnomalyAnalysis,
  Machine,
  MachineOee,
  MachineStatus,
  SensorMetricTrigger,
  TelemetryPoint,
} from '@/types/industrial';

const ROLLING_WINDOW_SIZE = 20;

interface SensorSpec {
  trigger: Exclude<SensorMetricTrigger, 'none'>;
  key: 'vibrationRms' | 'temperatureC' | 'currentA' | 'rpm';
  label: string;
  unit: string;
  tolerancePct: number;
  minStdFloor: number;
  weight: number;
  hardCriticalThreshold?: number;
}

const SENSOR_SPECS: SensorSpec[] = [
  {
    trigger: 'vibration',
    key: 'vibrationRms',
    label: 'Vibration RMS',
    unit: 'mm/s',
    tolerancePct: 0.14,
    minStdFloor: 0.25,
    weight: 1.1,
    hardCriticalThreshold: 6.0,
  },
  {
    trigger: 'temperature',
    key: 'temperatureC',
    label: 'Core Temperature',
    unit: '°C',
    tolerancePct: 0.065,
    minStdFloor: 2.0,
    weight: 1.05,
    hardCriticalThreshold: 85.0,
  },
  {
    trigger: 'current',
    key: 'currentA',
    label: 'Motor Current',
    unit: 'A',
    tolerancePct: 0.08,
    minStdFloor: 2.0,
    weight: 1.0,
  },
  {
    trigger: 'rpm',
    key: 'rpm',
    label: 'Shaft Speed',
    unit: 'RPM',
    tolerancePct: 0.025,
    minStdFloor: 30,
    weight: 0.95,
  },
];

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function computeRollingStats(values: number[]): {
  mean: number;
  stdDev: number;
} {
  if (values.length === 0) {
    return { mean: 0, stdDev: 0 };
  }

  const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
  if (values.length < 2) {
    return { mean, stdDev: 0 };
  }

  const variance =
    values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / values.length;
  return { mean, stdDev: Math.sqrt(variance) };
}

interface SensorEvaluation {
  trigger: Exclude<SensorMetricTrigger, 'none'>;
  label: string;
  unit: string;
  currentValue: number;
  baselineValue: number;
  zScore: number;
  driftPct: number;
  hardCriticalBreach: boolean;
}

function evaluateSensors(
  point: Pick<TelemetryPoint, 'vibrationRms' | 'temperatureC' | 'currentA' | 'rpm'>,
  historyWindow: TelemetryPoint[],
  baseline: Machine['baseline'],
): SensorEvaluation[] {
  const recentWindow = historyWindow.slice(-ROLLING_WINDOW_SIZE);

  return SENSOR_SPECS.map((spec) => {
    const currentValue = point[spec.key];
    const baselineValue = baseline[spec.key];
    const stdFloor = Math.max(spec.minStdFloor, baselineValue * spec.tolerancePct);

    const driftPct =
      baselineValue > 0
        ? Math.abs(currentValue - baselineValue) / baselineValue
        : 0;

    const baselineZ = Math.abs(currentValue - baselineValue) / stdFloor;

    let zRaw = baselineZ;
    if (recentWindow.length >= 4) {
      const series = recentWindow.map((item) => item[spec.key]);
      const { mean, stdDev } = computeRollingStats(series);
      const effectiveStd = Math.max(stdFloor, stdDev);
      const rollingZ = Math.abs(currentValue - mean) / effectiveStd;
      // Preserve sensitivity against slow thermal/mechanical drift even as the rolling mean adapts
      zRaw = Math.max(rollingZ, baselineZ);
    }

    const hardCriticalBreach =
      spec.hardCriticalThreshold !== undefined &&
      currentValue >= spec.hardCriticalThreshold;

    return {
      trigger: spec.trigger,
      label: spec.label,
      unit: spec.unit,
      currentValue,
      baselineValue,
      zScore: roundTo(zRaw * spec.weight, 2),
      driftPct,
      hardCriticalBreach,
    };
  });
}

function classifyStatus(
  compositeZ: number,
  maxDriftPct: number,
  hasHardBreach: boolean,
): MachineStatus {
  if (compositeZ >= 3.5 || maxDriftPct > 0.3 || hasHardBreach) {
    return 'critical';
  }
  if (compositeZ >= 2.0 || maxDriftPct > 0.15) {
    return 'watch';
  }
  return 'healthy';
}

function computeRulHours(status: MachineStatus, healthScore: number): number {
  if (status === 'critical') {
    const ratio = clamp((healthScore - 5) / 45, 0, 1);
    return Math.round(1 + ratio * 15);
  }
  if (status === 'watch') {
    const ratio = clamp((healthScore - 50) / 35, 0, 1);
    return Math.round(18 + ratio * 78);
  }
  const ratio = clamp((healthScore - 75) / 25, 0, 1);
  return Math.round(720 + ratio * 480);
}

function computeLiveOee(
  status: MachineStatus,
  compositeZ: number,
  evals: SensorEvaluation[],
): MachineOee {
  const byTrigger = Object.fromEntries(
    evals.map((e) => [e.trigger, e]),
  ) as Record<Exclude<SensorMetricTrigger, 'none'>, SensorEvaluation>;

  const baseAvailability =
    status === 'critical'
      ? 78 - clamp((compositeZ - 3.5) * 4, 0, 16)
      : status === 'watch'
        ? 91 - clamp((compositeZ - 2.0) * 3, 0, 5)
        : 96.5 - clamp(compositeZ * 1.2, 0, 2.5);

  const performancePenalty =
    byTrigger.rpm.driftPct * 110 + byTrigger.current.driftPct * 38;
  const performance = clamp(96.5 - performancePenalty, 55, 98.5);

  const vibrationExcessDrift = Math.max(0, byTrigger.vibration.driftPct - 0.08);
  const qualityPenalty =
    vibrationExcessDrift * 28 + (status === 'critical' ? 2.5 : 0);
  const quality = clamp(99.3 - qualityPenalty, 72, 99.6);

  const availabilityRounded = roundTo(baseAvailability, 1);
  const performanceRounded = roundTo(performance, 1);
  const qualityRounded = roundTo(quality, 1);
  const overall = roundTo(
    (availabilityRounded * performanceRounded * qualityRounded) / 10000,
    1,
  );

  return {
    availability: availabilityRounded,
    performance: performanceRounded,
    quality: qualityRounded,
    overall,
  };
}

function computeLossPreventedInr(
  status: MachineStatus,
  compositeZ: number,
  hourlyDowntimeCostInr: number,
): number {
  if (status === 'healthy') {
    return 0;
  }
  if (status === 'critical') {
    const unplannedHours = 14 + clamp(compositeZ * 1.2, 0, 10);
    const plannedPmHours = 3.0;
    return Math.round((unplannedHours - plannedPmHours) * hourlyDowntimeCostInr);
  }
  const unplannedHours = 8 + clamp(compositeZ * 1.0, 0, 4);
  const plannedPmHours = 1.5;
  return Math.round((unplannedHours - plannedPmHours) * hourlyDowntimeCostInr);
}

const DIAGNOSTIC_PREFIX: Record<Exclude<SensorMetricTrigger, 'none'>, string> = {
  vibration: 'VIB',
  temperature: 'THM',
  current: 'CUR',
  rpm: 'RPM',
};

function buildDiagnostic(
  status: MachineStatus,
  dominant: SensorEvaluation,
  compositeZ: number,
): { diagnosticCode: string; explanation: string } {
  if (status === 'healthy') {
    return {
      diagnosticCode: 'NOM-000',
      explanation:
        'All 4 telemetry channels operating within nominal baseline tolerances (< 2.0σ).',
    };
  }

  const severityCode = status === 'critical' ? 'C01' : 'W02';
  const diagnosticCode = `${DIAGNOSTIC_PREFIX[dominant.trigger]}-${severityCode}`;
  const driftSigned =
    dominant.currentValue >= dominant.baselineValue ? '+' : '-';
  const driftLabel = `${driftSigned}${(dominant.driftPct * 100).toFixed(1)}%`;

  const actionNote =
    status === 'critical'
      ? 'Immediate inspection and controlled ramp-down advised.'
      : 'Schedule preventive maintenance window and monitor trend.';

  return {
    diagnosticCode,
    explanation: `${dominant.label} at ${dominant.currentValue.toFixed(1)} ${dominant.unit} (${driftLabel} vs baseline ${dominant.baselineValue} ${dominant.unit}, z=${compositeZ.toFixed(2)}σ). ${actionNote}`,
  };
}

export function evaluateTelemetryPoint(
  point: Omit<TelemetryPoint, 'zScore'>,
  precedingHistory: TelemetryPoint[],
  machine: Pick<Machine, 'baseline' | 'hourlyDowntimeCostInr'>,
): {
  scoredPoint: TelemetryPoint;
  analysis: AnomalyAnalysis;
  oee: MachineOee;
} {
  const evals = evaluateSensors(point, precedingHistory, machine.baseline);
  const dominant = evals.reduce((best, curr) =>
    curr.zScore > best.zScore ? curr : best,
  );
  const maxDriftEval = evals.reduce((best, curr) =>
    curr.driftPct > best.driftPct ? curr : best,
  );

  const compositeZ = dominant.zScore;
  const maxDriftPct = maxDriftEval.driftPct;
  const hasHardBreach = evals.some((e) => e.hardCriticalBreach);
  const status = classifyStatus(compositeZ, maxDriftPct, hasHardBreach);

  const penalty = clamp(compositeZ * 7.5 + maxDriftPct * 35, 0, 95);
  const healthScore = Math.round(clamp(100 - penalty, 5, 100));
  const rulHours = computeRulHours(status, healthScore);
  const oee = computeLiveOee(status, compositeZ, evals);
  const estimatedLossPreventedInr = computeLossPreventedInr(
    status,
    compositeZ,
    machine.hourlyDowntimeCostInr,
  );

  const triggerEvaluation =
    dominant.zScore >= maxDriftEval.zScore * 0.9 ? dominant : maxDriftEval;
  const primaryTrigger: SensorMetricTrigger =
    status === 'healthy' ? 'none' : triggerEvaluation.trigger;

  const { diagnosticCode, explanation } = buildDiagnostic(
    status,
    triggerEvaluation,
    compositeZ,
  );

  return {
    scoredPoint: {
      ...point,
      zScore: compositeZ,
    },
    analysis: {
      zScore: compositeZ,
      primaryTrigger,
      status,
      healthScore,
      rulHours,
      estimatedLossPreventedInr,
      diagnosticCode,
      explanation,
    },
    oee,
  };
}

export function analyzeMachine(machine: Machine): {
  status: MachineStatus;
  healthScore: number;
  rulHours: number;
  oee: MachineOee;
  analysis: AnomalyAnalysis;
} {
  const history = machine.telemetry;
  const latest = history[history.length - 1] ?? {
    timestamp: 'Baseline',
    vibrationRms: machine.baseline.vibrationRms,
    temperatureC: machine.baseline.temperatureC,
    currentA: machine.baseline.currentA,
    rpm: machine.baseline.rpm,
    zScore: 0,
  };

  const preceding = history.length > 1 ? history.slice(0, -1) : [];
  const { analysis, oee } = evaluateTelemetryPoint(
    {
      timestamp: latest.timestamp,
      vibrationRms: latest.vibrationRms,
      temperatureC: latest.temperatureC,
      currentA: latest.currentA,
      rpm: latest.rpm,
    },
    preceding,
    machine,
  );

  return {
    status: analysis.status,
    healthScore: analysis.healthScore,
    rulHours: analysis.rulHours,
    oee,
    analysis,
  };
}

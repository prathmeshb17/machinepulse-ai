import { analyzeMachine } from '@/lib/engine/anomalyEngine';
import type { ActiveFault, FaultType, Machine, TelemetryPoint } from '@/types/industrial';

const MAX_TELEMETRY_BUFFER = 40;

function gaussianNoise(): number {
  // Sum of 3 centered uniform samples approximates a bounded Gaussian (-1.5 to 1.5, std ~0.5)
  return Math.random() + Math.random() + Math.random() - 1.5;
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function formatClockTime(date: Date): string {
  return date.toTimeString().slice(0, 8);
}

export function generateNextTick(machine: Machine): Machine {
  const { baseline, activeFault } = machine;
  const isFaultActive = activeFault && activeFault.type !== 'none';
  const nextTicks = isFaultActive ? activeFault.ticksElapsed + 1 : 0;

  // Baseline Gaussian micro-noise
  let vibrationRms =
    baseline.vibrationRms * (1 + gaussianNoise() * 0.035);
  let temperatureC =
    baseline.temperatureC + gaussianNoise() * Math.max(0.6, baseline.temperatureC * 0.012);
  let currentA =
    baseline.currentA * (1 + gaussianNoise() * 0.025);
  let rpm =
    baseline.rpm * (1 + gaussianNoise() * 0.008);

  if (isFaultActive) {
    const severity = Math.max(0.5, activeFault.severityMultiplier);
    const ramp = Math.min(2.2, 0.25 + nextTicks * 0.16 * severity);

    switch (activeFault.type) {
      case 'bearing_wear': {
        vibrationRms += baseline.vibrationRms * 0.72 * ramp;
        currentA += baseline.currentA * 0.08 * ramp;
        temperatureC += 4.5 * ramp;
        rpm -= baseline.rpm * 0.022 * ramp + gaussianNoise() * 14 * ramp;
        break;
      }
      case 'thermal_overload': {
        temperatureC += baseline.temperatureC * 0.34 * ramp;
        currentA += baseline.currentA * 0.14 * ramp;
        vibrationRms += baseline.vibrationRms * 0.12 * ramp;
        if (ramp > 0.75) {
          rpm -= baseline.rpm * 0.085 * (ramp - 0.65);
        }
        break;
      }
      case 'phase_imbalance': {
        const oscillation = 0.28 + 0.16 * Math.sin(nextTicks * 1.8);
        currentA += baseline.currentA * oscillation * ramp;
        vibrationRms += baseline.vibrationRms * 0.34 * ramp;
        temperatureC += baseline.temperatureC * 0.16 * ramp;
        rpm -= baseline.rpm * 0.03 * ramp;
        break;
      }
      default:
        break;
    }
  }

  const nextPoint: TelemetryPoint = {
    timestamp: formatClockTime(new Date()),
    vibrationRms: roundTo(Math.max(0.1, vibrationRms), 2),
    temperatureC: roundTo(Math.max(15, temperatureC), 1),
    currentA: roundTo(Math.max(1, currentA), 1),
    rpm: Math.round(Math.max(100, rpm)),
    zScore: 0,
  };

  const nextTelemetry = [...machine.telemetry, nextPoint].slice(
    -MAX_TELEMETRY_BUFFER,
  );

  const updatedFault: ActiveFault | undefined = isFaultActive
    ? { ...activeFault, ticksElapsed: nextTicks }
    : undefined;

  const candidate: Machine = {
    ...machine,
    telemetry: nextTelemetry,
    activeFault: updatedFault,
  };

  const evaluated = analyzeMachine(candidate);
  const scoredTelemetry = candidate.telemetry.map((pt, idx) =>
    idx === candidate.telemetry.length - 1
      ? { ...pt, zScore: evaluated.analysis.zScore }
      : pt,
  );

  return {
    ...candidate,
    telemetry: scoredTelemetry,
    status: evaluated.status,
    healthScore: evaluated.healthScore,
    rulHours: evaluated.rulHours,
    oee: evaluated.oee,
    lastAnalysis: evaluated.analysis,
  };
}

export function injectFault(
  machine: Machine,
  faultType: FaultType,
  severityMultiplier = 1.0,
): Machine {
  if (faultType === 'none') {
    return clearFault(machine);
  }

  const withFault: Machine = {
    ...machine,
    activeFault: {
      type: faultType,
      severityMultiplier,
      injectedAt: formatClockTime(new Date()),
      ticksElapsed: 0,
    },
  };

  // Run one immediate tick so operators see instantaneous fault onset feedback
  return generateNextTick(withFault);
}

export function clearFault(machine: Machine): Machine {
  const baselinePoint: TelemetryPoint = {
    timestamp: formatClockTime(new Date()),
    vibrationRms: roundTo(machine.baseline.vibrationRms, 2),
    temperatureC: roundTo(machine.baseline.temperatureC, 1),
    currentA: roundTo(machine.baseline.currentA, 1),
    rpm: Math.round(machine.baseline.rpm),
    zScore: 0,
  };

  const resetCandidate: Machine = {
    ...machine,
    activeFault: undefined,
    telemetry: [baselinePoint],
  };

  const evaluated = analyzeMachine(resetCandidate);
  return {
    ...resetCandidate,
    status: evaluated.status,
    healthScore: evaluated.healthScore,
    rulHours: evaluated.rulHours,
    oee: evaluated.oee,
    lastAnalysis: evaluated.analysis,
  };
}

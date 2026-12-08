import { mapFaultToRouting } from '@/lib/engine/triageEngine';
import type {
  DiagnosticReport,
  Machine,
  SopStep,
  SparePart,
  TelemetryPoint,
  WorkOrder,
} from '@/types/industrial';

function formatInrPlain(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

function getLatestPoint(machine: Machine): TelemetryPoint {
  return (
    machine.telemetry[machine.telemetry.length - 1] ?? {
      timestamp: 'Baseline',
      vibrationRms: machine.baseline.vibrationRms,
      temperatureC: machine.baseline.temperatureC,
      currentA: machine.baseline.currentA,
      rpm: machine.baseline.rpm,
      zScore: 0,
    }
  );
}

function pctDelta(actual: number, baseline: number): string {
  if (baseline <= 0) return '0.0%';
  const pct = ((actual - baseline) / baseline) * 100;
  const sign = pct >= 0 ? '+' : '';
  return `${sign}${pct.toFixed(1)}%`;
}

function sumStepMinutes(steps: SopStep[]): number {
  return steps.reduce((sum, s) => sum + s.estimatedMins, 0);
}

export function generateFallbackDiagnosis(
  machine: Machine,
  activeWorkOrder?: WorkOrder,
): DiagnosticReport {
  const latest = getLatestPoint(machine);
  const routing = mapFaultToRouting(machine);
  const requiredPart = activeWorkOrder?.requiredPart ?? routing.requiredPart;
  const faultType = machine.activeFault?.type ?? 'none';
  const trigger = machine.lastAnalysis?.primaryTrigger ?? 'none';
  const zScore = machine.lastAnalysis?.zScore ?? latest.zScore;

  const vibDelta = pctDelta(latest.vibrationRms, machine.baseline.vibrationRms);
  const tempDelta = pctDelta(latest.temperatureC, machine.baseline.temperatureC);
  const curDelta = pctDelta(latest.currentA, machine.baseline.currentA);
  const rpmDelta = pctDelta(latest.rpm, machine.baseline.rpm);

  const generatedAt = new Date().toTimeString().slice(0, 8);

  const isMobileDevice = /android|iphone|ipad|ipod|mobile|tablet/i.test(
    `${machine.name} ${machine.type} ${machine.zone}`,
  );

  const isComputeHost =
    !isMobileDevice &&
    (machine.id === 'HOST-PC' ||
      /laptop|browser|system monitor|desktop|windows|mac|linux/i.test(
        `${machine.name} ${machine.type} ${machine.zone}`,
      ));

  if (isMobileDevice) {
    if (machine.status === 'healthy') {
      const healthyMobileSteps: SopStep[] = [
        {
          step: 1,
          action:
            'Confirm screen brightness and location/camera apps are not running unnecessarily in the background.',
          estimatedMins: 1,
          safetyCritical: false,
        },
        {
          step: 2,
          action:
            'Check phone Settings → Battery / Device Care to verify background usage stays low.',
          estimatedMins: 2,
          safetyCritical: false,
        },
        {
          step: 3,
          action:
            'Close unused heavy browser tabs or games to keep RAM pressure low.',
          estimatedMins: 2,
          safetyCritical: false,
        },
        {
          step: 4,
          action:
            'Keep the device out of direct sunlight or thick covers while fast-charging.',
          estimatedMins: 1,
          safetyCritical: false,
        },
        {
          step: 5,
          action:
            'Confirm the phone stays cool, responsive, and within normal thermal/load limits.',
          estimatedMins: 1,
          safetyCritical: false,
        },
      ];

      return {
        machineId: machine.id,
        generatedAt,
        rootCauseTitle: 'Mobile Device Health — Operating Normally',
        confidencePercent: 96,
        technicalAnalysis: `${machine.name} is running smoothly at ${machine.healthScore}% Health (load index ${latest.vibrationRms.toFixed(2)}, thermal index ${latest.temperatureC.toFixed(1)} °C, power index ${latest.currentA.toFixed(1)} A, z=${zScore.toFixed(2)}σ).`,
        safetyLockoutWarning:
          'MOBILE DEVICE CARE: Avoid leaving the phone in direct sunlight or under pillows/blankets while charging.',
        repairChecklist: healthyMobileSteps,
        shiftReschedulingAdvice:
          'No action needed — your mobile device has plenty of headroom for normal use and live monitoring.',
        estimatedRepairTimeMins: sumStepMinutes(healthyMobileSteps),
        requiredPart: 'No hardware part needed',
        engineSource: 'edge-fallback',
      };
    }

    const mobileAlertSteps: SopStep[] = [
      {
        step: 1,
        action:
          'Swipe away heavy background apps (games, video editors, camera) and extra browser tabs.',
        estimatedMins: 2,
        safetyCritical: false,
      },
      {
        step: 2,
        action:
          'Unplug the fast charger if the phone back feels warm, and remove any thick case briefly to cool down.',
        estimatedMins: 3,
        safetyCritical: true,
      },
      {
        step: 3,
        action:
          'Lower screen brightness and turn off unused Hotspot, GPS, or 5G tethering while idle.',
        estimatedMins: 2,
        safetyCritical: false,
      },
      {
        step: 4,
        action:
          'Open Settings → Battery / Device Care to check if a single app is draining CPU in the background.',
        estimatedMins: 3,
        safetyCritical: false,
      },
      {
        step: 5,
        action:
          'Monitor Live Telemetry for 2 minutes to confirm load settles back into the Healthy green zone.',
        estimatedMins: 2,
        safetyCritical: false,
      },
    ];

    return {
      machineId: machine.id,
      generatedAt,
      rootCauseTitle:
        'High Mobile App / Browser Load & Battery Thermal Warning',
      confidencePercent: Math.min(96, Math.round(78 + Math.min(18, zScore * 2.5))),
      technicalAnalysis: `${machine.name} showed elevated device load (load index ${latest.vibrationRms.toFixed(2)} [${vibDelta}], thermal index ${latest.temperatureC.toFixed(1)} °C [${tempDelta}], memory/power index ${latest.currentA.toFixed(1)} A [${curDelta}], z=${zScore.toFixed(2)}σ).`,
      safetyLockoutWarning:
        'BATTERY THERMAL SAFETY: Unplug fast charging immediately if the phone feels hot; never charge a warm phone under pillows or bedding.',
      repairChecklist: mobileAlertSteps,
      shiftReschedulingAdvice:
        'Pause heavy background apps or fast charging for 5–10 minutes until device temperature and load stabilize.',
      estimatedRepairTimeMins: sumStepMinutes(mobileAlertSteps),
      requiredPart: 'Battery & Background App Optimization',
      engineSource: 'edge-fallback',
    };
  }

  if (isComputeHost) {
    if (machine.status === 'healthy') {
      const healthyPcSteps: SopStep[] = [
        {
          step: 1,
          action:
            'Confirm laptop intake and exhaust vents are clear on a flat, hard surface for optimal cooling.',
          estimatedMins: 2,
          safetyCritical: false,
        },
        {
          step: 2,
          action:
            'Check Task Manager / System Monitor to confirm no runaway background processes are holding CPU > 60%.',
          estimatedMins: 3,
          safetyCritical: false,
        },
        {
          step: 3,
          action:
            'Review active browser tabs and suspend unused heavy web apps to keep memory overhead low.',
          estimatedMins: 3,
          safetyCritical: false,
        },
        {
          step: 4,
          action:
            'Verify AC charger connection and battery health mode if running continuous monitoring.',
          estimatedMins: 2,
          safetyCritical: false,
        },
        {
          step: 5,
          action:
            'Confirm system remains quiet, responsive, and within nominal thermal/load range.',
          estimatedMins: 2,
          safetyCritical: false,
        },
      ];

      return {
        machineId: machine.id,
        generatedAt,
        rootCauseTitle: 'Laptop / Host System Health — Operating Normally',
        confidencePercent: 96,
        technicalAnalysis: `${machine.name} is running smoothly at ${machine.healthScore}% Health (load index ${latest.vibrationRms.toFixed(2)}, thermal index ${latest.temperatureC.toFixed(1)} °C, power index ${latest.currentA.toFixed(1)} A, clock ${Math.round(latest.rpm)} MHz, z=${zScore.toFixed(2)}σ).`,
        safetyLockoutWarning:
          'DEVICE CARE: Keep exhaust vents unobstructed and avoid placing the laptop on soft fabric (beds/pillows) during heavy workloads.',
        repairChecklist: healthyPcSteps,
        shiftReschedulingAdvice:
          'No action needed — your computer has ample headroom for normal work and live monitoring.',
        estimatedRepairTimeMins: sumStepMinutes(healthyPcSteps),
        requiredPart: 'No hardware part needed',
        engineSource: 'edge-fallback',
      };
    }

    const pcSteps: SopStep[] = [
      {
        step: 1,
        action:
          'Open Task Manager (Ctrl+Shift+Esc on Windows) and sort by CPU and Memory to identify top resource-heavy apps.',
        estimatedMins: 3,
        safetyCritical: false,
      },
      {
        step: 2,
        action:
          'Close unnecessary heavy browser tabs, background updaters, or idle containers causing sustained CPU/RAM load.',
        estimatedMins: 5,
        safetyCritical: false,
      },
      {
        step: 3,
        action:
          'Check cooling vents and fan airflow; move the laptop onto a hard flat desk or cooling stand.',
        estimatedMins: 5,
        safetyCritical: true,
      },
      {
        step: 4,
        action:
          'If opening the chassis to clean fan dust or re-paste heatsink, shut down completely and unplug AC power first.',
        estimatedMins: 15,
        safetyCritical: true,
      },
      {
        step: 5,
        action:
          'Watch the Live Telemetry load graph for 2–3 minutes to verify CPU/RAM pressure drops back into the Healthy green zone.',
        estimatedMins: 3,
        safetyCritical: false,
      },
    ];

    return {
      machineId: machine.id,
      generatedAt,
      rootCauseTitle:
        'High CPU / Memory Workload & Laptop Thermal Load Spike',
      confidencePercent: Math.min(96, Math.round(78 + Math.min(18, zScore * 2.5))),
      technicalAnalysis: `${machine.name} experienced elevated system load (load index ${latest.vibrationRms.toFixed(2)} [${vibDelta}], thermal index ${latest.temperatureC.toFixed(1)} °C [${tempDelta}], memory/power draw ${latest.currentA.toFixed(1)} A [${curDelta}], z=${zScore.toFixed(2)}σ).`,
      safetyLockoutWarning:
        'ELECTRONICS SAFETY: Never spray compressed air into spinning fans or open the bottom cover while plugged into AC power or battery.',
      repairChecklist: pcSteps,
      shiftReschedulingAdvice:
        'Pause heavy background downloads, video renders, or extra browser tabs for a few minutes to let CPU temperatures settle.',
      estimatedRepairTimeMins: sumStepMinutes(pcSteps),
      requiredPart: 'Cooling Vent Cleaning / Thermal Service',
      engineSource: 'edge-fallback',
    };
  }

  if (
    machine.status !== 'healthy' &&
    (faultType === 'bearing_wear' || trigger === 'vibration')
  ) {
    const steps: SopStep[] = [
      {
        step: 1,
        action: `Execute Lockout/Tagout (LOTO) on ${machine.id} main breaker and verify zero shaft rotation with handheld tachometer.`,
        estimatedMins: 10,
        safetyCritical: true,
      },
      {
        step: 2,
        action: `Remove drive housing guard and inspect primary bearing raceway / seal assembly for spalling, play, or grease carbonization.`,
        estimatedMins: 20,
        safetyCritical: false,
      },
      {
        step: 3,
        action: `Extract worn assembly and install verified replacement (${requiredPart}) using controlled induction heater / hydraulic puller.`,
        estimatedMins: 40,
        safetyCritical: true,
      },
      {
        step: 4,
        action: `Laser-align coupling and belt tension to OEM spec, then apply metered high-temperature NLGI-2 synthetic grease.`,
        estimatedMins: 20,
        safetyCritical: false,
      },
      {
        step: 5,
        action: `Clear LOTO, run 10-minute unloaded break-in, and confirm Vibration RMS settles below ${(machine.baseline.vibrationRms * 1.15).toFixed(2)} mm/s.`,
        estimatedMins: 15,
        safetyCritical: true,
      },
    ];

    return {
      machineId: machine.id,
      generatedAt,
      rootCauseTitle:
        machine.id === 'HYD-03'
          ? 'Hydraulic Cylinder Seal & Bearing Raceway Degradation'
          : 'Rolling Element Bearing Wear & Shaft Micro-Misalignment',
      confidencePercent: Math.min(97, Math.round(78 + Math.min(19, zScore * 2.5))),
      technicalAnalysis: `Vibration RMS surged to ${latest.vibrationRms.toFixed(2)} mm/s (${vibDelta} vs ${machine.baseline.vibrationRms} mm/s baseline, composite z=${zScore.toFixed(2)}σ). Secondary frictional loading pushed core temperature to ${latest.temperatureC.toFixed(1)} °C (${tempDelta}) and current draw to ${latest.currentA.toFixed(1)} A (${curDelta}), dropping OEE to ${machine.oee.overall.toFixed(1)}% with ~${machine.rulHours} hrs RUL remaining.`,
      safetyLockoutWarning: `MANDATORY LOTO: Isolate 415V 3-phase supply, bleed stored kinetic/hydraulic pressure on ${machine.id}, and attach personal padlock + tag before removing rotating guards.`,
      repairChecklist: steps,
      shiftReschedulingAdvice:
        machine.status === 'critical'
          ? `Halt ${machine.id} immediately after current cycle to prevent catastrophic seizure (${formatInrPlain(machine.hourlyDowntimeCostInr)}/hr downtime risk). Divert pending ${machine.zone} jobs to standby shift capacity for ~${sumStepMinutes(steps)} mins.`
          : `Complete current high-priority batch on ${machine.id} within ${Math.min(4, Math.max(1, Math.floor(machine.rulHours / 12)))} hrs, then schedule ${routing.assignedTeam} during shift changeover.`,
      estimatedRepairTimeMins: sumStepMinutes(steps),
      requiredPart,
      engineSource: 'edge-fallback',
    };
  }

  if (
    machine.status !== 'healthy' &&
    (faultType === 'thermal_overload' || trigger === 'temperature')
  ) {
    const steps: SopStep[] = [
      {
        step: 1,
        action: `Perform electrical LOTO on ${machine.id} and allow hot oil/coolant loop to depressurize below 45 °C before opening lines.`,
        estimatedMins: 15,
        safetyCritical: true,
      },
      {
        step: 2,
        action: `Inspect coolant manifold, radiator fins, and strainer screen for scale buildup, sludge blockage, or airflow restriction.`,
        estimatedMins: 20,
        safetyCritical: false,
      },
      {
        step: 3,
        action: `Replace faulty thermal regulation assembly with ${requiredPart} and pressure-test seals at 1.25x operating bar.`,
        estimatedMins: 35,
        safetyCritical: true,
      },
      {
        step: 4,
        action: `Top up synthetic coolant/lubricant to sight-glass nominal mark and bleed air pockets from high-point vent valve.`,
        estimatedMins: 15,
        safetyCritical: false,
      },
      {
        step: 5,
        action: `Restart under 75% load for 15 minutes and verify temperature stabilizes near ${machine.baseline.temperatureC.toFixed(1)} °C.`,
        estimatedMins: 15,
        safetyCritical: true,
      },
    ];

    return {
      machineId: machine.id,
      generatedAt,
      rootCauseTitle: 'Coolant Loop Thermal Overload & Heat Exchanger Fouling',
      confidencePercent: Math.min(96, Math.round(76 + Math.min(20, zScore * 2.5))),
      technicalAnalysis: `Core temperature climbed to ${latest.temperatureC.toFixed(1)} °C (${tempDelta} vs ${machine.baseline.temperatureC} °C baseline, z=${zScore.toFixed(2)}σ), accompanied by ${latest.currentA.toFixed(1)} A current draw (${curDelta}) and ${Math.round(latest.rpm)} RPM thermal derating (${rpmDelta}). Remaining Useful Life is estimated at ${machine.rulHours} hrs at ${machine.oee.overall.toFixed(1)}% OEE.`,
      safetyLockoutWarning: `THERMAL & PRESSURE HAZARD: Do NOT open pressurized coolant/oil caps above 50 °C. Lock out main isolator and wear heat-resistant PPE + face shield.`,
      repairChecklist: steps,
      shiftReschedulingAdvice:
        machine.status === 'critical'
          ? `Step down load or pause ${machine.id} immediately to prevent winding insulation breakdown and oil varnishing. Re-route ${machine.zone} jobs for ~${sumStepMinutes(steps)} mins.`
          : `Reduce continuous duty cycle by 15% and schedule ${routing.assignedTeam} before peak afternoon ambient heat.`,
      estimatedRepairTimeMins: sumStepMinutes(steps),
      requiredPart,
      engineSource: 'edge-fallback',
    };
  }

  if (
    machine.status !== 'healthy' &&
    (faultType === 'phase_imbalance' || trigger === 'current')
  ) {
    const steps: SopStep[] = [
      {
        step: 1,
        action: `Execute LOTO at MCC feeder panel for ${machine.id}, wait 5 minutes for VFD DC-bus capacitor discharge, and verify 0V with CAT-IV meter.`,
        estimatedMins: 15,
        safetyCritical: true,
      },
      {
        step: 2,
        action: `Measure L1-L2-L3 phase resistance and insulation resistance (Megger >= 100 MOhm) across stator leads and terminal lugs.`,
        estimatedMins: 20,
        safetyCritical: true,
      },
      {
        step: 3,
        action: `Inspect contactor pits / inverter stage for thermal discoloration and install replacement ${requiredPart}.`,
        estimatedMins: 35,
        safetyCritical: true,
      },
      {
        step: 4,
        action: `Torque all 3-phase busbar lugs to OEM Nm spec and run thermal camera check on incoming MCC breaker.`,
        estimatedMins: 15,
        safetyCritical: false,
      },
      {
        step: 5,
        action: `Restore power, ramp VFD to ${machine.baseline.rpm} RPM, and confirm phase current balance within ±3% of ${machine.baseline.currentA.toFixed(1)} A.`,
        estimatedMins: 15,
        safetyCritical: true,
      },
    ];

    return {
      machineId: machine.id,
      generatedAt,
      rootCauseTitle: '3-Phase Supply Imbalance & Drive Stage Switching Fault',
      confidencePercent: Math.min(95, Math.round(75 + Math.min(20, zScore * 2.5))),
      technicalAnalysis: `Motor current spiked to ${latest.currentA.toFixed(1)} A (${curDelta} vs ${machine.baseline.currentA} A baseline, z=${zScore.toFixed(2)}σ), inducing torque ripple that raised vibration to ${latest.vibrationRms.toFixed(2)} mm/s (${vibDelta}) and temperature to ${latest.temperatureC.toFixed(1)} °C (${tempDelta}).`,
      safetyLockoutWarning: `ARC-FLASH & DC BUS HAZARD: Confirm zero energy state on 415V MCC and wait full VFD capacitor bleed time before touching ${requiredPart} terminals.`,
      repairChecklist: steps,
      shiftReschedulingAdvice:
        machine.status === 'critical'
          ? `Trip ${machine.id} offline cleanly at current part boundary to prevent stator burnout. Assign ${routing.assignedTeam} immediately (2h SLA).`
          : `Avoid high-torque heavy cuts on ${machine.id} until ${routing.assignedTeam} inspects phase lugs at next shift break.`,
      estimatedRepairTimeMins: sumStepMinutes(steps),
      requiredPart,
      engineSource: 'edge-fallback',
    };
  }

  if (machine.status !== 'healthy') {
    const steps: SopStep[] = [
      {
        step: 1,
        action: `Apply LOTO on ${machine.id} main control cabinet and verify zero stored mechanical energy.`,
        estimatedMins: 10,
        safetyCritical: true,
      },
      {
        step: 2,
        action: `Inspect drive belt tension, pulley alignment, and encoder feedback coupling for slip or glazing.`,
        estimatedMins: 20,
        safetyCritical: false,
      },
      {
        step: 3,
        action: `Replace worn transmission hardware with ${requiredPart} and verify pulley runout tolerances.`,
        estimatedMins: 30,
        safetyCritical: false,
      },
      {
        step: 4,
        action: `Recalibrate speed sensor / VFD closed-loop PID gains against handheld optical tachometer.`,
        estimatedMins: 15,
        safetyCritical: false,
      },
      {
        step: 5,
        action: `Perform 10-minute verification run and confirm RPM holds within ±2% of ${machine.baseline.rpm} RPM.`,
        estimatedMins: 10,
        safetyCritical: true,
      },
    ];

    return {
      machineId: machine.id,
      generatedAt,
      rootCauseTitle: 'Mechanical Drive Slip & Closed-Loop Speed Instability',
      confidencePercent: 84,
      technicalAnalysis: `Shaft speed drifted to ${Math.round(latest.rpm)} RPM (${rpmDelta} vs ${machine.baseline.rpm} RPM baseline, z=${zScore.toFixed(2)}σ), degrading Performance OEE to ${machine.oee.performance.toFixed(1)}% with ${machine.rulHours} hrs RUL.`,
      safetyLockoutWarning: `PINCH-POINT & LOTO HAZARD: Lock out main power and remove belt guard only after full spindle stop.`,
      repairChecklist: steps,
      shiftReschedulingAdvice: `Schedule ${routing.assignedTeam} within SLA (${routing.slaHours}h) to restore full throughput in ${machine.zone}.`,
      estimatedRepairTimeMins: sumStepMinutes(steps),
      requiredPart,
      engineSource: 'edge-fallback',
    };
  }

  const preventiveSteps: SopStep[] = [
    {
      step: 1,
      action: `Verify ${machine.id} safety interlocks, e-stop circuit, and enclosure cooling fans during routine walkdown.`,
      estimatedMins: 5,
      safetyCritical: true,
    },
    {
      step: 2,
      action: `Log spot vibration (${latest.vibrationRms.toFixed(2)} mm/s) and thermal (${latest.temperatureC.toFixed(1)} °C) readings against shift baseline.`,
      estimatedMins: 5,
      safetyCritical: false,
    },
    {
      step: 3,
      action: `Inspect lubrication sight glasses, air filter differential gauge, and chip/coolant sump cleanliness.`,
      estimatedMins: 10,
      safetyCritical: false,
    },
    {
      step: 4,
      action: `Confirm spare kit (${requiredPart}) remains staged in storeroom above reorder threshold.`,
      estimatedMins: 5,
      safetyCritical: false,
    },
    {
      step: 5,
      action: `Sign off shift PM log and retain ${machine.id} in full production rotation.`,
      estimatedMins: 5,
      safetyCritical: false,
    },
  ];

  return {
    machineId: machine.id,
    generatedAt,
    rootCauseTitle: 'Nominal Baseline Health — Preventive Inspection Plan',
    confidencePercent: 95,
    technicalAnalysis: `${machine.id} (${machine.name}) is operating nominally at ${machine.healthScore}% Health, ${machine.oee.overall.toFixed(1)}% Overall OEE, and ${machine.rulHours} hrs RUL. Latest readings: Vibration ${latest.vibrationRms.toFixed(2)} mm/s (${vibDelta}), Temp ${latest.temperatureC.toFixed(1)} °C (${tempDelta}), Current ${latest.currentA.toFixed(1)} A (${curDelta}), Speed ${Math.round(latest.rpm)} RPM (${rpmDelta}), z=${zScore.toFixed(2)}σ.`,
    safetyLockoutWarning: `STANDARD PPE & GUARDING: Keep enclosure doors latched during active spindle run; apply LOTO before any interior filter or coolant service.`,
    repairChecklist: preventiveSteps,
    shiftReschedulingAdvice: `No rescheduling required. ${machine.id} is cleared for full Shift A & Shift B production targets.`,
    estimatedRepairTimeMins: sumStepMinutes(preventiveSteps),
    requiredPart,
    engineSource: 'edge-fallback',
  };
}

function findMentionedMachine(
  questionLower: string,
  allMachines: Machine[],
  fallbackMachine: Machine,
): { target: Machine; explicitlyMentioned: boolean } {
  for (const m of allMachines) {
    if (questionLower.includes(m.id.toLowerCase())) {
      return { target: m, explicitlyMentioned: true };
    }
  }

  const keywordMap: Array<[RegExp, string]> = [
    [/\b(cnc|milling|mill)\b/, 'CNC-01'],
    [/\b(compressor|air)\b/, 'CMP-02'],
    [/\b(hydraulic|stamping|press)\b/, 'HYD-03'],
    [/\b(conveyor|induction|motor)\b/, 'MTR-04'],
    [/\b(injection|molding|plastic)\b/, 'INJ-05'],
    [/\b(chiller|cooling)\b/, 'CHL-06'],
    [/\b(laptop|my pc|host|computer)\b/, 'HOST-PC'],
  ];

  for (const [pattern, id] of keywordMap) {
    if (pattern.test(questionLower)) {
      const found = allMachines.find((m) => m.id === id);
      if (found) return { target: found, explicitlyMentioned: true };
    }
  }

  return { target: fallbackMachine, explicitlyMentioned: false };
}

export function generateFallbackChatReply(
  question: string,
  machine: Machine,
  allMachines: Machine[],
  workOrders: WorkOrder[],
  spareParts: SparePart[],
  history: Array<{ role: string; content: string }> = [],
): string {
  const q = question.trim().toLowerCase();
  const { target, explicitlyMentioned } = findMentionedMachine(
    q,
    allMachines,
    machine,
  );
  const latest = getLatestPoint(target);
  const z = target.lastAnalysis?.zScore ?? latest.zScore;

  const healthyCount = allMachines.filter((m) => m.status === 'healthy').length;
  const criticalMachines = allMachines.filter((m) => m.status === 'critical');
  const watchMachines = allMachines.filter((m) => m.status === 'watch');
  const activeOrders = workOrders.filter((wo) => wo.status !== 'resolved');

  // 1. Friendly greetings
  if (
    /^(hi|hii+|hello|hey+|namaste|yo|hola|good morning|good afternoon|good evening|sup)\b/.test(
      q,
    )
  ) {
    const alertNote =
      criticalMachines.length > 0
        ? `${criticalMachines.map((m) => m.id).join(', ')} needs urgent attention right now`
        : watchMachines.length > 0
          ? `${watchMachines.map((m) => m.id).join(', ')} should be checked soon`
          : 'all machines are running smoothly';
    return `Hey! Good to see you on shift. Quick pulse check: ${healthyCount} of ${allMachines.length} machines are healthy and ${alertNote}. You're currently looking at ${machine.id} (${machine.name}) — ask me anything about batch safety, repairs, spare parts, or how any metric works!`;
  }

  // 2. Casual check-ins & gratitude
  if (/\b(how are you|how r u|how's it going|what's up|whats up)\b/.test(q)) {
    return `Doing great and keeping an eye on all ${allMachines.length} machines! Right now there are ${activeOrders.length} active alert(s) on the floor, and ${target.id} is ${target.status === 'healthy' ? 'running smoothly' : `flagged as ${target.status.toUpperCase()}`}. What would you like to check?`;
  }

  if (/^(thanks|thank you|thx|ty|awesome|great|nice|cool|ok|okay|got it)\b/.test(q)) {
    return `Anytime! Always here if you want to check another machine, review a repair step, or test a fault scenario.`;
  }

  if (/\b(who are you|what can you do|help me|what do you do|capabilities)\b/.test(q)) {
    return `I'm your Shift Engineer buddy! I watch live sensor streams across all ${allMachines.length} factory machines and can help you with:\n• Batch safety ("Can ${target.id} finish a 2-hour run?")\n• Highest ₹ downtime risk across the floor\n• Specific machine checks (just name CNC-01, HYD-03, etc.)\n• Spare parts & work-order priorities\n• Plain-English explanations of OEE, Z-score, RUL, or LOTO safety.`;
  }

  // 3. Plain-English concept explanations (OEE, Z-score, RUL, LOTO)
  if (/\b(what is|explain|meaning of|define)\b/.test(q) || /\b(oee|z-score|z score|rul|loto)\b/.test(q)) {
    if (q.includes('oee')) {
      return `OEE (Overall Equipment Effectiveness) is like a machine's report card out of 100%, combining Availability (uptime), Performance (speed), and Quality (defect-free output). Right now ${target.id}'s OEE is ${target.oee.overall.toFixed(1)}% (Availability ${target.oee.availability}%, Performance ${target.oee.performance}%, Quality ${target.oee.quality}%).`;
    }
    if (q.includes('z-score') || q.includes('z score') || q.includes('sigma')) {
      return `Think of Z-score as a "weirdness meter": it measures how far today's sensor reading is from normal. Under 2.0σ is Healthy, 2.0–3.4σ means Needs Check (Watch), and 3.5σ+ is Critical. ${target.id} is currently at z=${z.toFixed(2)}σ.`;
    }
    if (q.includes('rul')) {
      return `RUL stands for Remaining Useful Life — an estimate of how many operating hours a machine has left before a likely breakdown if nothing is fixed. ${target.id} currently has ~${target.rulHours} hrs of RUL.`;
    }
    if (q.includes('loto')) {
      return `LOTO means Lockout/Tagout: before any technician opens a machine guard or touches wiring, they isolate the main 415V power breaker, bleed hydraulic/air pressure, and attach a personal padlock + tag so nobody can accidentally turn it on.`;
    }
  }

  // 4. Batch safety question
  if (
    q.includes('batch') ||
    q.includes('2-hour') ||
    q.includes('2 hour') ||
    q.includes('safe') ||
    q.includes('finish')
  ) {
    if (target.status === 'critical') {
      return `NO — Do NOT run a 2-hour batch on ${target.id} (${target.name}). It is currently CRITICAL (z=${z.toFixed(2)}σ, Health ${target.healthScore}%, Est. RUL ${target.rulHours} hrs, Vibration ${latest.vibrationRms.toFixed(2)} mm/s, Temp ${latest.temperatureC.toFixed(1)} °C). Continuing exposes the plant to ${formatInrPlain(target.hourlyDowntimeCostInr)}/hr unplanned downtime. Pause at the current cycle boundary and run LOTO service immediately.`;
    }
    if (target.status === 'watch') {
      return `CAUTION — ${target.id} needs attention (z=${z.toFixed(2)}σ, Health ${target.healthScore}%, Est. RUL ${target.rulHours} hrs). It can likely finish a single 2-hour batch under lighter load, provided operators watch ${target.lastAnalysis?.primaryTrigger ?? 'telemetry'} closely and service it right after to protect ${formatInrPlain(target.lastAnalysis?.estimatedLossPreventedInr ?? target.hourlyDowntimeCostInr * 6)} in potential downtime.`;
    }
    return `YES — ${target.id} (${target.name}) is HEALTHY (z=${z.toFixed(2)}σ, Health ${target.healthScore}%, OEE ${target.oee.overall.toFixed(1)}%, Est. RUL ${target.rulHours} hrs). All 4 sensors are inside normal limits, so a 2-hour batch is safe to run.`;
  }

  // 5. Highest ₹ downtime risk / ROI / money saved
  if (
    q.includes('highest') ||
    q.includes('risk') ||
    q.includes('downtime') ||
    q.includes('₹') ||
    q.includes('inr') ||
    q.includes('money') ||
    q.includes('saved') ||
    q.includes('cost') ||
    q.includes('roi')
  ) {
    const sortedByRisk = [...allMachines].sort((a, b) => {
      const riskA =
        (a.lastAnalysis?.estimatedLossPreventedInr ?? 0) +
        (a.status === 'critical' ? 1000000 : a.status === 'watch' ? 250000 : 0) +
        a.hourlyDowntimeCostInr;
      const riskB =
        (b.lastAnalysis?.estimatedLossPreventedInr ?? 0) +
        (b.status === 'critical' ? 1000000 : b.status === 'watch' ? 250000 : 0) +
        b.hourlyDowntimeCostInr;
      return riskB - riskA;
    });

    const top = sortedByRisk[0];
    const atRisk = allMachines.filter((m) => m.status !== 'healthy');
    const totalAtRiskInr = atRisk.reduce(
      (sum, m) => sum + (m.lastAnalysis?.estimatedLossPreventedInr ?? 0),
      0,
    );

    if (!top) {
      return 'No machines are registered on the floor right now.';
    }

    if (atRisk.length === 0) {
      return `Great news: all ${allMachines.length} machines are currently HEALTHY! By hourly production value, ${top.id} (${top.name}) carries the highest downtime rate at ${formatInrPlain(top.hourlyDowntimeCostInr)}/hr, followed by ${sortedByRisk[1]?.id ?? 'N/A'} (${formatInrPlain(sortedByRisk[1]?.hourlyDowntimeCostInr ?? 0)}/hr).`;
    }

    const topSavings =
      top.lastAnalysis?.estimatedLossPreventedInr ??
      top.hourlyDowntimeCostInr * 10;
    return `Highest Risk Asset: ${top.id} (${top.name}, ${top.zone}) — Status ${top.status.toUpperCase()}, RUL ${top.rulHours} hrs, downtime rate ${formatInrPlain(top.hourlyDowntimeCostInr)}/hr, and ${formatInrPlain(topSavings)} at-risk intervention value. Across ${atRisk.length} machine(s) needing attention, total active downtime exposure being prevented is ${formatInrPlain(totalAtRiskInr)}.`;
  }

  // 6. Spare parts & shift actions priority
  if (
    q.includes('part') ||
    q.includes('spare') ||
    q.includes('stock') ||
    q.includes('priorit') ||
    q.includes('shift') ||
    q.includes('work order') ||
    q.includes('fix first') ||
    q.includes('what should i')
  ) {
    const sortedOrders = [...activeOrders].sort(
      (a, b) => a.slaHours - b.slaHours,
    );
    const lowParts = spareParts.filter((p) => p.stockQty <= p.reorderLevel);

    const orderText =
      sortedOrders.length > 0
        ? `Top Priority Tickets: ${sortedOrders
            .slice(0, 3)
            .map(
              (wo) =>
                `${wo.id} (${wo.machineId}, ${wo.severity.toUpperCase()}, SLA ${wo.slaHours}h, needs ${wo.requiredPart})`,
            )
            .join('; ')}.`
        : 'All maintenance queues are clear — zero open work orders right now!';

    const partsText =
      lowParts.length > 0
        ? `Low-Stock Parts Needing Reorder: ${lowParts
            .map(
              (p) =>
                `${p.name} [${p.sku}: ${p.stockQty} left vs reorder ${p.reorderLevel}]`,
            )
            .join(', ')}.`
        : 'All spare parts are currently well stocked above reorder levels.';

    return `${orderText} ${partsText}`;
  }

  // 7. Floor-wide status overview
  if (
    q.includes('all machine') ||
    q.includes('floor') ||
    q.includes('factory') ||
    q.includes('fleet') ||
    q.includes('summary') ||
    q.includes('status') ||
    q.includes('overview')
  ) {
    const list = allMachines
      .map((m) => `${m.id} (${m.status === 'watch' ? 'Needs Check' : m.status}, ${m.healthScore}%)`)
      .join(', ');
    return `Here's the live floor snapshot (${healthyCount}/${allMachines.length} healthy, ${activeOrders.length} active alert(s)): ${list}. Want me to zoom into any specific machine?`;
  }

  // 8. Specific sensor channel questions
  if (/\b(vibration|vib|shake|bearing)\b/.test(q)) {
    return `${target.id} vibration is ${latest.vibrationRms.toFixed(2)} mm/s (normal baseline: ${target.baseline.vibrationRms.toFixed(2)} mm/s, ${pctDelta(latest.vibrationRms, target.baseline.vibrationRms)}). ${latest.vibrationRms > target.baseline.vibrationRms * 1.25 ? 'That is elevated — worth checking bearing alignment or running AI Root-Cause Diagnosis.' : 'That looks steady and within normal limits.'}`;
  }
  if (/\b(temp|temperature|heat|hot|cool|overheat)\b/.test(q)) {
    return `${target.id} core temperature is ${latest.temperatureC.toFixed(1)} °C (normal baseline: ${target.baseline.temperatureC.toFixed(1)} °C, ${pctDelta(latest.temperatureC, target.baseline.temperatureC)}). ${latest.temperatureC > target.baseline.temperatureC * 1.15 ? 'It is running warm — check coolant flow and fan filters.' : 'Temperature is right in the safe zone.'}`;
  }
  if (/\b(current|amps|amp|power|electric|voltage|surge)\b/.test(q)) {
    return `${target.id} motor current is ${latest.currentA.toFixed(1)} A (normal baseline: ${target.baseline.currentA.toFixed(1)} A, ${pctDelta(latest.currentA, target.baseline.currentA)}). ${latest.currentA > target.baseline.currentA * 1.15 ? 'Power draw is elevated — inspect phase balance and drive load.' : 'Electrical draw looks normal.'}`;
  }
  if (/\b(rpm|speed|fast|slow)\b/.test(q)) {
    return `${target.id} is running at ${Math.round(latest.rpm)} RPM (normal baseline: ${target.baseline.rpm} RPM, ${pctDelta(latest.rpm, target.baseline.rpm)}).`;
  }

  // 9. Explicit machine check or natural follow-up ("tell me more", "why", etc.)
  if (explicitlyMentioned) {
    return `${target.id} (${target.name} in ${target.zone}) is currently ${target.status === 'watch' ? 'NEEDS CHECK' : target.status.toUpperCase()} — Health ${target.healthScore}%, OEE ${target.oee.overall.toFixed(1)}%, Est. RUL ${target.rulHours} hrs. Live sensors: Vibration ${latest.vibrationRms.toFixed(2)} mm/s, Temp ${latest.temperatureC.toFixed(1)} °C, Current ${latest.currentA.toFixed(1)} A, Speed ${Math.round(latest.rpm)} RPM.`;
  }

  const lastAssistantMsg = [...history]
    .reverse()
    .find((m) => m.role === 'assistant');
  if (
    lastAssistantMsg &&
    /\b(why|how|more|details|fix|solve|what now)\b/.test(q)
  ) {
    return target.status === 'healthy'
      ? `${target.id} is already healthy (${target.healthScore}% health, z=${z.toFixed(2)}σ), so no repair is needed right now! If you want to test a repair workflow, click "Inject Test Fault Here" above or switch Target Asset to a machine that needs attention.`
      : `For ${target.id}, ${target.lastAnalysis?.explanation ?? 'telemetry is drifting from baseline.'} Click "Run AI Root-Cause Diagnosis" on the left to get the exact LOTO warning and 5-step repair checklist.`;
  }

  // 10. Conversational general fallback
  return `Got it! On ${target.id} (${target.name}), everything is ${target.status === 'healthy' ? 'running smoothly' : `in ${target.status.toUpperCase()} state`} (${target.healthScore}% health, ${target.oee.overall.toFixed(1)}% OEE, ${target.rulHours} hrs left), and there are ${activeOrders.length} active alert(s) across the floor. Feel free to ask me about any specific machine (like HYD-03 or CNC-01), spare parts, ₹ savings, or factory terms!`;
}

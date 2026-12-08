import type { Machine, TelemetryPoint } from '@/types/industrial';

export {
  analyzeMachine,
  computeRollingStats,
  evaluateTelemetryPoint,
} from '@/lib/engine/anomalyEngine';
export {
  clearFault,
  generateNextTick,
  injectFault,
} from '@/lib/engine/simulator';
export {
  generateSampleFaultCsv,
  parseSensorCsv,
} from '@/lib/engine/csvParser';
export {
  mapFaultToRouting,
  syncWorkOrdersForFleet,
  syncWorkOrdersForMachine,
  type FaultRouting,
} from '@/lib/engine/triageEngine';
export {
  generateFallbackChatReply,
  generateFallbackDiagnosis,
} from '@/lib/engine/copilotFallback';

export const ENGINE_PHASE_STATUS = 'active-phase-4' as const;

export function getLatestTelemetry(machine: Machine): TelemetryPoint {
  const latest = machine.telemetry[machine.telemetry.length - 1];
  if (latest) {
    return latest;
  }

  return {
    timestamp: 'Baseline',
    vibrationRms: machine.baseline.vibrationRms,
    temperatureC: machine.baseline.temperatureC,
    currentA: machine.baseline.currentA,
    rpm: machine.baseline.rpm,
    zScore: 0,
  };
}

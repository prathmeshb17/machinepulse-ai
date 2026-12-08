export type MachineStatus = 'healthy' | 'watch' | 'critical';

export type FaultType =
  | 'none'
  | 'bearing_wear'
  | 'thermal_overload'
  | 'phase_imbalance';

export type SensorMetricTrigger =
  | 'vibration'
  | 'temperature'
  | 'current'
  | 'rpm'
  | 'none';

export interface ActiveFault {
  type: FaultType;
  severityMultiplier: number;
  injectedAt: string;
  ticksElapsed: number;
}

export interface AnomalyAnalysis {
  zScore: number;
  primaryTrigger: SensorMetricTrigger;
  status: MachineStatus;
  healthScore: number;
  rulHours: number;
  estimatedLossPreventedInr: number;
  diagnosticCode: string;
  explanation: string;
}

export interface TelemetryPoint {
  timestamp: string;
  vibrationRms: number;
  temperatureC: number;
  currentA: number;
  rpm: number;
  zScore: number;
}

export interface MachineOee {
  availability: number;
  performance: number;
  quality: number;
  overall: number;
}

export interface Machine {
  id: string;
  name: string;
  type: string;
  zone: string;
  status: MachineStatus;
  healthScore: number;
  oee: MachineOee;
  rulHours: number;
  hourlyDowntimeCostInr: number;
  baseline: {
    vibrationRms: number;
    temperatureC: number;
    currentA: number;
    rpm: number;
  };
  telemetry: TelemetryPoint[];
  activeFault?: ActiveFault;
  lastAnalysis?: AnomalyAnalysis;
}

export interface WorkOrder {
  id: string;
  machineId: string;
  machineName: string;
  severity: 'watch' | 'critical';
  issueSummary: string;
  assignedTeam: string;
  slaHours: number;
  requiredPart: string;
  estimatedLossPreventedInr: number;
  status: 'open' | 'in_progress' | 'resolved';
  createdAt: string;
}

export interface SparePart {
  id: string;
  name: string;
  sku: string;
  stockQty: number;
  reorderLevel: number;
  unitCostInr: number;
}

export interface CsvAnalysisResult {
  ok: boolean;
  error?: string;
  rowCount: number;
  skippedRows?: number;
  mappingSummary?: string;
  points: TelemetryPoint[];
  peakZScore: number;
  analysis?: AnomalyAnalysis;
  oee?: MachineOee;
}

export type CopilotEngineSource = 'gemini' | 'groq' | 'edge-fallback';

export interface SopStep {
  step: number;
  action: string;
  estimatedMins: number;
  safetyCritical: boolean;
}

export interface DiagnosticReport {
  machineId: string;
  generatedAt: string;
  rootCauseTitle: string;
  confidencePercent: number;
  technicalAnalysis: string;
  safetyLockoutWarning: string;
  repairChecklist: SopStep[];
  shiftReschedulingAdvice: string;
  estimatedRepairTimeMins: number;
  requiredPart: string;
  engineSource: CopilotEngineSource;
}

export interface CopilotMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  engineSource?: CopilotEngineSource;
}

export type PersistenceMode =
  | 'supabase'
  | 'upstash'
  | 'local-file'
  | 'browser-local';

export interface FleetSnapshot {
  machines: Machine[];
  workOrders: WorkOrder[];
  spareParts: SparePart[];
  verifiedSavingsInr: number;
  partsSpendInr: number;
  updatedAt: string;
}

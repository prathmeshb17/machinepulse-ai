import type { FaultType, Machine, MachineStatus } from '@/types/industrial';

const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

export function formatInr(amount: number): string {
  return inrFormatter.format(amount);
}

export const FAULT_LABELS: Record<FaultType, string> = {
  none: 'Nominal',
  bearing_wear: 'Bearing Wear',
  thermal_overload: 'Overheating',
  phase_imbalance: 'Power Surge',
};

export const STATUS_META: Record<
  MachineStatus,
  {
    label: string;
    badgeClass: string;
    barClass: string;
    dotClass: string;
    textClass: string;
  }
> = {
  healthy: {
    label: 'Healthy',
    badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    barClass: 'bg-emerald-500',
    dotClass: 'bg-emerald-500',
    textClass: 'text-emerald-700',
  },
  watch: {
    label: 'Needs Check',
    badgeClass: 'border-amber-200 bg-amber-50 text-amber-800',
    barClass: 'bg-amber-500',
    dotClass: 'bg-amber-500',
    textClass: 'text-amber-700',
  },
  critical: {
    label: 'Critical',
    badgeClass: 'border-rose-200 bg-rose-50 text-rose-700',
    barClass: 'bg-rose-500',
    dotClass: 'bg-rose-500',
    textClass: 'text-rose-700',
  },
};

export function getPlainEnglishSummary(machine: Machine): string {
  if (machine.status === 'healthy') {
    return 'Operating normally';
  }

  const fault = machine.activeFault?.type ?? 'none';
  const trigger = machine.lastAnalysis?.primaryTrigger ?? 'none';
  const isCritical = machine.status === 'critical';

  if (fault === 'bearing_wear' || trigger === 'vibration') {
    return isCritical
      ? 'Critical vibration spike — immediate check needed'
      : 'Bearing wear detected — service soon';
  }

  if (fault === 'thermal_overload' || trigger === 'temperature') {
    return isCritical
      ? 'Critical overheating — pause & inspect cooling'
      : 'Running warm — check cooling soon';
  }

  if (fault === 'phase_imbalance' || trigger === 'current') {
    return isCritical
      ? 'Critical power surge — immediate electrical check'
      : 'Electrical draw rising — inspect power load';
  }

  return isCritical
    ? 'Critical speed drop — immediate service needed'
    : 'Speed drift detected — schedule check soon';
}

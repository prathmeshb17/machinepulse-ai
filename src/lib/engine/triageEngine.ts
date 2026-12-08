import type { Machine, WorkOrder } from '@/types/industrial';

export interface FaultRouting {
  assignedTeam: string;
  requiredPart: string;
  slaHours: number;
}

function getNextWorkOrderId(existingOrders: WorkOrder[]): string {
  const maxNum = existingOrders.reduce((max, order) => {
    const match = /^WO-(\d+)$/.exec(order.id);
    if (!match) return max;
    const num = Number(match[1]);
    return Number.isFinite(num) && num > max ? num : max;
  }, 1000);

  return `WO-${maxNum + 1}`;
}

function getLatestMachineTimestamp(machine: Machine): string {
  const latest = machine.telemetry[machine.telemetry.length - 1];
  return latest?.timestamp ?? '09:10:00';
}

export function mapFaultToRouting(machine: Machine): FaultRouting {
  const faultType = machine.activeFault?.type ?? 'none';
  const trigger = machine.lastAnalysis?.primaryTrigger ?? 'none';
  const slaHours = machine.status === 'critical' ? 2 : 12;

  if (/android|iphone|ipad|ipod|mobile|tablet/i.test(`${machine.name} ${machine.type} ${machine.zone}`)) {
    return {
      assignedTeam: 'Mobile & Edge Device Support',
      requiredPart: 'Battery & Thermal Check',
      slaHours,
    };
  }

  if (
    machine.id === 'HOST-PC' ||
    /laptop|browser|system monitor|desktop/i.test(
      `${machine.type} ${machine.zone}`,
    )
  ) {
    return {
      assignedTeam: 'IT & Edge Hardware Team',
      requiredPart: 'Thermal Coolant Valve',
      slaHours,
    };
  }

  if (faultType === 'bearing_wear' || trigger === 'vibration') {
    return {
      assignedTeam: 'Mechanical Reliability Team',
      requiredPart:
        machine.id === 'HYD-03'
          ? 'Hydraulic Seal Kit'
          : 'SKF Deep Groove Bearing',
      slaHours,
    };
  }

  if (faultType === 'thermal_overload' || trigger === 'temperature') {
    return {
      assignedTeam: 'Thermal & HVAC Systems',
      requiredPart: 'Thermal Coolant Valve',
      slaHours,
    };
  }

  if (faultType === 'phase_imbalance' || trigger === 'current') {
    return {
      assignedTeam: 'Electrical & Drives Team',
      requiredPart:
        machine.id === 'MTR-04' || machine.id === 'CMP-02'
          ? 'Contactor Relay'
          : 'IGBT Inverter Module',
      slaHours,
    };
  }

  return {
    assignedTeam: 'General Plant Maintenance',
    requiredPart: 'V-Belt Drive Set',
    slaHours,
  };
}

export function syncWorkOrdersForMachine(
  machine: Machine,
  existingOrders: WorkOrder[],
): WorkOrder[] {
  if (machine.status !== 'watch' && machine.status !== 'critical') {
    return existingOrders;
  }

  const routing = mapFaultToRouting(machine);
  const issueSummary =
    machine.lastAnalysis?.explanation ??
    `${machine.name} flagged ${machine.status.toUpperCase()} anomaly.`;
  const estimatedLossPreventedInr =
    machine.lastAnalysis?.estimatedLossPreventedInr ??
    (machine.status === 'critical'
      ? machine.hourlyDowntimeCostInr * 11
      : machine.hourlyDowntimeCostInr * 6.5);

  const activeIndex = existingOrders.findIndex(
    (order) =>
      order.machineId === machine.id &&
      (order.status === 'open' || order.status === 'in_progress'),
  );

  if (activeIndex === -1) {
    const newOrder: WorkOrder = {
      id: getNextWorkOrderId(existingOrders),
      machineId: machine.id,
      machineName: machine.name,
      severity: machine.status,
      issueSummary,
      assignedTeam: routing.assignedTeam,
      slaHours: routing.slaHours,
      requiredPart: routing.requiredPart,
      estimatedLossPreventedInr,
      status: 'open',
      createdAt: getLatestMachineTimestamp(machine),
    };

    return [newOrder, ...existingOrders];
  }

  const currentOrder = existingOrders[activeIndex];
  const shouldEscalate =
    currentOrder.severity === 'watch' && machine.status === 'critical';

  const updatedOrder: WorkOrder = {
    ...currentOrder,
    severity: shouldEscalate ? 'critical' : currentOrder.severity,
    slaHours: shouldEscalate ? 2 : currentOrder.slaHours,
    assignedTeam: shouldEscalate ? routing.assignedTeam : currentOrder.assignedTeam,
    requiredPart: shouldEscalate ? routing.requiredPart : currentOrder.requiredPart,
    issueSummary,
    estimatedLossPreventedInr: Math.max(
      currentOrder.estimatedLossPreventedInr,
      estimatedLossPreventedInr,
    ),
  };

  return existingOrders.map((order, idx) =>
    idx === activeIndex ? updatedOrder : order,
  );
}

export function syncWorkOrdersForFleet(
  machines: Machine[],
  existingOrders: WorkOrder[],
): WorkOrder[] {
  return machines.reduce(
    (orders, machine) => syncWorkOrdersForMachine(machine, orders),
    existingOrders,
  );
}

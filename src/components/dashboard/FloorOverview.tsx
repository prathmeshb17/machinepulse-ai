'use client';

import { useState, useSyncExternalStore } from 'react';
import {
  Activity,
  Flame,
  Laptop,
  Plus,
  RotateCcw,
  Server,
  SlidersHorizontal,
  Zap,
} from 'lucide-react';
import { AddMachineModal } from '@/components/dashboard/AddMachineModal';
import { MachineCard } from '@/components/dashboard/MachineCard';
import { useFleet } from '@/context/FleetContext';
import type { FaultType, MachineStatus } from '@/types/industrial';

const emptySubscribe = () => () => {};

function useIsLocalhostClient(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () =>
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1',
    () => false,
  );
}

const STATUS_PRIORITY: Record<MachineStatus, number> = {
  critical: 0,
  watch: 1,
  healthy: 2,
};

const PROBLEM_BUTTONS: Array<{
  type: Exclude<FaultType, 'none'>;
  label: string;
  icon: typeof Activity;
}> = [
  { type: 'bearing_wear', label: 'Bearing Wear', icon: Activity },
  { type: 'thermal_overload', label: 'Overheating', icon: Flame },
  { type: 'phase_imbalance', label: 'Power Surge', icon: Zap },
];

export function FloorOverview() {
  const {
    machines,
    selectedMachine,
    setSelectedMachineId,
    triggerFault,
    resetMachine,
    addMachine,
    removeMachine,
    isScanningLaptop,
    laptopHostSnapshot,
    toggleLaptopScan,
    inspectTelemetry,
    openInCopilot,
  } = useFleet();

  const [showSensorNumbers, setShowSensorNumbers] = useState<boolean>(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);
  const isLocalhost = useIsLocalhostClient();

  const sortedMachines = [...machines].sort(
    (a, b) => STATUS_PRIORITY[a.status] - STATUS_PRIORITY[b.status],
  );

  const activeFaultType = selectedMachine.activeFault?.type ?? 'none';

  return (
    <section aria-label="Shop Floor Overview" className="space-y-4">
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-2xs xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-xs font-semibold text-slate-800">
            Simulate a Factory Problem:
          </span>

          <select
            aria-label="Choose machine to simulate a problem"
            value={selectedMachine.id}
            onChange={(e) => setSelectedMachineId(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800"
          >
            {machines.map((m) => (
              <option key={m.id} value={m.id}>
                {m.id} — {m.name}
              </option>
            ))}
          </select>

          <div className="flex flex-wrap items-center gap-1.5">
            {PROBLEM_BUTTONS.map((btn) => {
              const Icon = btn.icon;
              const isActive = activeFaultType === btn.type;
              return (
                <button
                  key={btn.type}
                  type="button"
                  onClick={() => triggerFault(selectedMachine.id, btn.type)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                    isActive
                      ? 'border-rose-300 bg-rose-50 text-rose-700'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{btn.label}</span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => resetMachine(selectedMachine.id)}
              disabled={
                activeFaultType === 'none' &&
                selectedMachine.status === 'healthy'
              }
              className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Fix / Reset</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start xl:self-auto">
          <button
            type="button"
            role="switch"
            aria-checked={showSensorNumbers}
            onClick={() => setShowSensorNumbers((prev) => !prev)}
            className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-slate-500" />
            <span>Show Live Sensor Numbers</span>
            <span
              className={`inline-flex h-4 w-7 items-center rounded-full p-0.5 transition-colors ${
                showSensorNumbers ? 'bg-cyan-600' : 'bg-slate-300'
              }`}
            >
              <span
                className={`h-3 w-3 rounded-full bg-white transition-transform ${
                  showSensorNumbers ? 'translate-x-3' : 'translate-x-0'
                }`}
              />
            </span>
          </button>

          <button
            type="button"
            onClick={toggleLaptopScan}
            title={
              isLocalhost
                ? 'Safely read live CPU, RAM, and clock speed from this laptop (read-only)'
                : 'Cloud websites cannot read your personal laptop hardware — scans the Vercel cloud server instead (use Upload CSV for your laptop log)'
            }
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
              isScanningLaptop
                ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            {isLocalhost ? (
              <Laptop
                className={`h-3.5 w-3.5 ${isScanningLaptop ? 'text-emerald-600' : 'text-slate-500'}`}
              />
            ) : (
              <Server
                className={`h-3.5 w-3.5 ${isScanningLaptop ? 'text-emerald-600' : 'text-slate-500'}`}
              />
            )}
            <span>
              {isScanningLaptop
                ? isLocalhost
                  ? 'Stop Laptop Scan'
                  : 'Stop Server Scan'
                : isLocalhost
                  ? 'Scan This Laptop'
                  : 'Scan Cloud Server'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setIsAddModalOpen(true)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-cyan-600 bg-cyan-600 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-cyan-700"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Machine</span>
          </button>
        </div>
      </div>

      {isScanningLaptop && laptopHostSnapshot ? (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-xs ${
            laptopHostSnapshot.isCloudHosted || !isLocalhost
              ? 'border-amber-200 bg-amber-50/80 text-amber-950'
              : 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`h-2 w-2 animate-pulse rounded-full ${
                laptopHostSnapshot.isCloudHosted || !isLocalhost
                  ? 'bg-amber-500'
                  : 'bg-emerald-500'
              }`}
            />
            <span className="font-semibold">
              {laptopHostSnapshot.isCloudHosted || !isLocalhost
                ? 'Vercel Cloud Server (Not Your Personal Laptop):'
                : 'This Laptop:'}
            </span>
            <span>{laptopHostSnapshot.cpuModel}</span>
          </div>
          <div className="flex flex-wrap items-center gap-3 font-mono text-[11px]">
            <span>CPU: {laptopHostSnapshot.cpuUsagePct.toFixed(1)}%</span>
            <span>•</span>
            <span>
              RAM: {laptopHostSnapshot.usedMemGb} / {laptopHostSnapshot.totalMemGb} GB (
              {laptopHostSnapshot.memoryUsagePct.toFixed(0)}%)
            </span>
            <span>•</span>
            <span>Clock: {laptopHostSnapshot.avgClockMhz} MHz</span>
            {laptopHostSnapshot.isCloudHosted || !isLocalhost ? (
              <>
                <span>•</span>
                <span className="font-sans font-medium text-amber-800">
                  Run locally for your laptop sensors, or use Upload CSV
                </span>
              </>
            ) : (
              <>
                <span>•</span>
                <span className="font-sans text-emerald-700">
                  Read-only OS monitor
                </span>
              </>
            )}
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {sortedMachines.map((machine) => (
          <MachineCard
            key={machine.id}
            machine={machine}
            isSelected={machine.id === selectedMachine.id}
            showSensors={showSensorNumbers}
            canRemove={machines.length > 1}
            onSelect={setSelectedMachineId}
            onOpenCopilot={openInCopilot}
            onInspectTelemetry={inspectTelemetry}
            onRemove={removeMachine}
          />
        ))}
      </div>

      <AddMachineModal
        key={machines.length}
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        existingCount={machines.length}
        onAddMachine={addMachine}
      />
    </section>
  );
}

'use client';

import { useState, type FormEvent } from 'react';
import { Cpu, Plus, Sparkles, X } from 'lucide-react';
import type { NewMachineInput } from '@/context/FleetContext';

interface AddMachineModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingCount: number;
  onAddMachine: (input: NewMachineInput) => { ok: boolean; error?: string };
}

const MACHINE_PRESETS: Array<{ label: string; data: NewMachineInput }> = [
  {
    label: 'CNC Lathe',
    data: {
      id: 'LTH-07',
      name: '4-Axis CNC Turning Lathe',
      type: 'CNC Turning Center',
      zone: 'Zone B',
      hourlyDowntimeCostInr: 14500,
      baseline: {
        vibrationRms: 1.9,
        temperatureC: 50,
        currentA: 30,
        rpm: 3200,
      },
    },
  },
  {
    label: 'Robotic Welder',
    data: {
      id: 'WLD-08',
      name: '6-Axis MIG Robotic Welder',
      type: 'Automated Welding Cell',
      zone: 'Welding Bay',
      hourlyDowntimeCostInr: 19500,
      baseline: {
        vibrationRms: 2.1,
        temperatureC: 64,
        currentA: 58,
        rpm: 1200,
      },
    },
  },
  {
    label: 'Steam Boiler',
    data: {
      id: 'BLR-09',
      name: 'Packaged Steam Boiler',
      type: 'Thermal Utility Unit',
      zone: 'Utilities',
      hourlyDowntimeCostInr: 22000,
      baseline: {
        vibrationRms: 1.6,
        temperatureC: 76,
        currentA: 40,
        rpm: 1800,
      },
    },
  },
];

export function AddMachineModal({
  isOpen,
  onClose,
  existingCount,
  onAddMachine,
}: AddMachineModalProps) {
  const suggestedId = `MCH-${String(existingCount + 1).padStart(2, '0')}`;

  const [id, setId] = useState<string>(suggestedId);
  const [name, setName] = useState<string>('');
  const [type, setType] = useState<string>('Industrial Machine');
  const [zone, setZone] = useState<string>('Zone B');
  const [downtimeCost, setDowntimeCost] = useState<string>('15000');
  const [vibrationRms, setVibrationRms] = useState<string>('1.8');
  const [temperatureC, setTemperatureC] = useState<string>('50');
  const [currentA, setCurrentA] = useState<string>('32');
  const [rpm, setRpm] = useState<string>('1800');
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) {
    return null;
  }

  const applyPreset = (preset: NewMachineInput) => {
    setId(preset.id);
    setName(preset.name);
    setType(preset.type);
    setZone(preset.zone);
    setDowntimeCost(String(preset.hourlyDowntimeCostInr));
    setVibrationRms(String(preset.baseline.vibrationRms));
    setTemperatureC(String(preset.baseline.temperatureC));
    setCurrentA(String(preset.baseline.currentA));
    setRpm(String(preset.baseline.rpm));
    setError(null);
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    const vib = Number(vibrationRms);
    const temp = Number(temperatureC);
    const cur = Number(currentA);
    const speed = Number(rpm);
    const cost = Number(downtimeCost);

    if (
      !Number.isFinite(vib) ||
      vib <= 0 ||
      !Number.isFinite(temp) ||
      temp <= 0 ||
      !Number.isFinite(cur) ||
      cur <= 0 ||
      !Number.isFinite(speed) ||
      speed <= 0 ||
      !Number.isFinite(cost) ||
      cost <= 0
    ) {
      setError('All baseline numbers and downtime cost must be greater than 0.');
      return;
    }

    const result = onAddMachine({
      id,
      name,
      type,
      zone,
      hourlyDowntimeCostInr: cost,
      baseline: {
        vibrationRms: vib,
        temperatureC: temp,
        currentA: cur,
        rpm: speed,
      },
    });

    if (!result.ok) {
      setError(result.error ?? 'Could not add machine.');
      return;
    }

    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-machine-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-sm"
    >
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-cyan-200 bg-cyan-50 text-cyan-700">
              <Cpu className="h-4 w-4" />
            </div>
            <div>
              <h2
                id="add-machine-title"
                className="text-base font-semibold text-slate-900"
              >
                Add New Factory Machine
              </h2>
              <p className="text-xs text-slate-500">
                Register a new machine model with its normal baseline numbers.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Add Machine modal"
            className="rounded-lg border border-slate-200 bg-slate-50 p-1.5 text-slate-500 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 overflow-y-auto p-5">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600">
              <Sparkles className="h-3.5 w-3.5 text-cyan-600" />
              <span>Quick Fill Presets:</span>
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {MACHINE_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => applyPreset(preset.data)}
                  className="rounded-full border border-cyan-200 bg-white px-3 py-1 text-xs font-medium text-cyan-800 transition-colors hover:bg-cyan-50"
                >
                  + {preset.label}
                </button>
              ))}
            </div>
          </div>

          {error ? (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="new-machine-id"
                className="block text-xs font-medium text-slate-700"
              >
                Machine ID
              </label>
              <input
                id="new-machine-id"
                type="text"
                required
                value={id}
                onChange={(e) => setId(e.target.value)}
                placeholder="e.g. LTH-07"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-cyan-500 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="new-machine-zone"
                className="block text-xs font-medium text-slate-700"
              >
                Factory Zone
              </label>
              <input
                id="new-machine-zone"
                type="text"
                required
                value={zone}
                onChange={(e) => setZone(e.target.value)}
                placeholder="e.g. Zone B"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-cyan-500 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="new-machine-name"
                className="block text-xs font-medium text-slate-700"
              >
                Machine Name
              </label>
              <input
                id="new-machine-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. 4-Axis CNC Turning Lathe"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-cyan-500 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="new-machine-type"
                className="block text-xs font-medium text-slate-700"
              >
                Machine Type
              </label>
              <input
                id="new-machine-type"
                type="text"
                value={type}
                onChange={(e) => setType(e.target.value)}
                placeholder="e.g. CNC Turning Center"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-cyan-500 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="new-machine-cost"
                className="block text-xs font-medium text-slate-700"
              >
                Downtime Cost (₹ / hour)
              </label>
              <input
                id="new-machine-cost"
                type="number"
                min={500}
                step={500}
                required
                value={downtimeCost}
                onChange={(e) => setDowntimeCost(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-cyan-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="border-t border-slate-200 pt-3">
            <p className="text-xs font-semibold text-slate-800">
              Normal Operating Baseline
            </p>
            <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <label
                  htmlFor="new-machine-vib"
                  className="block text-[11px] font-medium text-slate-600"
                >
                  Vibration (mm/s)
                </label>
                <input
                  id="new-machine-vib"
                  type="number"
                  step="0.1"
                  min="0.1"
                  required
                  value={vibrationRms}
                  onChange={(e) => setVibrationRms(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-cyan-500 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="new-machine-temp"
                  className="block text-[11px] font-medium text-slate-600"
                >
                  Temp (°C)
                </label>
                <input
                  id="new-machine-temp"
                  type="number"
                  step="0.5"
                  min="15"
                  required
                  value={temperatureC}
                  onChange={(e) => setTemperatureC(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-cyan-500 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="new-machine-cur"
                  className="block text-[11px] font-medium text-slate-600"
                >
                  Current (A)
                </label>
                <input
                  id="new-machine-cur"
                  type="number"
                  step="0.5"
                  min="1"
                  required
                  value={currentA}
                  onChange={(e) => setCurrentA(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-cyan-500 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="new-machine-rpm"
                  className="block text-[11px] font-medium text-slate-600"
                >
                  Speed (RPM)
                </label>
                <input
                  id="new-machine-rpm"
                  type="number"
                  step="50"
                  min="100"
                  required
                  value={rpm}
                  onChange={(e) => setRpm(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-cyan-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-600 bg-cyan-600 px-4 py-2 text-xs font-semibold text-white hover:bg-cyan-700"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Machine to Floor</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

'use client';

import {
  Activity,
  ArrowRight,
  Bot,
  Flame,
  Gauge,
  Trash2,
  Zap,
} from 'lucide-react';
import { getLatestTelemetry } from '@/lib/engine';
import { getPlainEnglishSummary, STATUS_META } from '@/lib/formatters';
import type { Machine } from '@/types/industrial';

interface MachineCardProps {
  machine: Machine;
  isSelected: boolean;
  showSensors: boolean;
  canRemove: boolean;
  onSelect: (machineId: string) => void;
  onOpenCopilot: (machineId: string) => void;
  onInspectTelemetry: (machineId: string) => void;
  onRemove: (machineId: string) => void;
}

export function MachineCard({
  machine,
  isSelected,
  showSensors,
  canRemove,
  onSelect,
  onOpenCopilot,
  onInspectTelemetry,
  onRemove,
}: MachineCardProps) {
  const statusMeta = STATUS_META[machine.status];
  const latest = getLatestTelemetry(machine);
  const summary = getPlainEnglishSummary(machine);
  const needsAttention = machine.status !== 'healthy';

  const sensorTiles = [
    {
      label: 'Vibration',
      value: latest.vibrationRms.toFixed(2),
      unit: 'mm/s',
      icon: Activity,
    },
    {
      label: 'Temp',
      value: latest.temperatureC.toFixed(1),
      unit: '°C',
      icon: Flame,
    },
    {
      label: 'Current',
      value: latest.currentA.toFixed(1),
      unit: 'A',
      icon: Zap,
    },
    {
      label: 'RPM',
      value: Math.round(latest.rpm).toLocaleString('en-IN'),
      unit: 'rpm',
      icon: Gauge,
    },
  ];

  return (
    <article
      onClick={() => onSelect(machine.id)}
      className={`flex cursor-pointer flex-col justify-between rounded-xl border bg-white p-5 shadow-2xs transition-all ${
        isSelected
          ? 'border-cyan-500 ring-2 ring-cyan-500/20'
          : 'border-slate-200 hover:border-slate-300 hover:shadow-sm'
      }`}
    >
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-semibold text-cyan-700">
                {machine.id}
              </span>
              <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                {machine.zone}
              </span>
            </div>
            <h3 className="mt-1.5 truncate text-base font-semibold text-slate-900">
              {machine.name}
            </h3>
          </div>

          <span
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${statusMeta.badgeClass}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`} />
            {statusMeta.label}
          </span>
        </div>

        <div className="mt-4">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-600">{summary}</span>
            <span
              className={`ml-2 shrink-0 font-mono font-semibold tabular-nums ${statusMeta.textClass}`}
            >
              {machine.healthScore}%
            </span>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full transition-all ${statusMeta.barClass}`}
              style={{
                width: `${Math.max(0, Math.min(100, machine.healthScore))}%`,
              }}
            />
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3">
          <div>
            <p className="text-[11px] font-medium text-slate-500">Efficiency</p>
            <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-slate-900">
              {machine.oee.overall.toFixed(1)}%
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-slate-500">
              Est. Time Left
            </p>
            <p
              className={`mt-0.5 font-mono text-base font-semibold tabular-nums ${
                machine.rulHours <= 48
                  ? 'text-rose-700'
                  : machine.rulHours <= 168
                    ? 'text-amber-700'
                    : 'text-slate-900'
              }`}
            >
              {machine.rulHours} hrs
            </p>
          </div>
        </div>

        {showSensors ? (
          <div className="mt-4 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3">
            {sensorTiles.map((tile) => {
              const Icon = tile.icon;
              return (
                <div
                  key={tile.label}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2"
                >
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>{tile.label}</span>
                    <Icon className="h-3 w-3 text-cyan-600" />
                  </div>
                  <p className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-slate-900">
                    {tile.value}{' '}
                    <span className="font-normal text-slate-500">
                      {tile.unit}
                    </span>
                  </p>
                </div>
              );
            })}
          </div>
        ) : null}
      </div>

      <div
        className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-3"
        onClick={(e) => e.stopPropagation()}
      >
        {needsAttention ? (
          <>
            <button
              type="button"
              onClick={() => onOpenCopilot(machine.id)}
              className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-white transition-colors ${
                machine.status === 'critical'
                  ? 'bg-rose-600 hover:bg-rose-700'
                  : 'bg-amber-600 hover:bg-amber-700'
              }`}
            >
              <Bot className="h-3.5 w-3.5" />
              <span>Fix with AI Copilot</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onInspectTelemetry(machine.id)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
            >
              Telemetry
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => onInspectTelemetry(machine.id)}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-cyan-300 hover:bg-cyan-50 hover:text-cyan-900"
          >
            <Activity className="h-3.5 w-3.5 text-cyan-600" />
            <span>Inspect Live Telemetry</span>
          </button>
        )}

        <button
          type="button"
          disabled={!canRemove}
          onClick={() => onRemove(machine.id)}
          aria-label={`Remove ${machine.id}`}
          title={
            canRemove
              ? `Remove ${machine.id} from floor`
              : 'At least one machine must remain on the floor'
          }
          className="inline-flex shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 p-2 text-slate-500 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </article>
  );
}

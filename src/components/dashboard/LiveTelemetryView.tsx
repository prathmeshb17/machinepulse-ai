'use client';

import { useId, useSyncExternalStore } from 'react';
import {
  Activity,
  Flame,
  RotateCcw,
  Zap,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useFleet } from '@/context/FleetContext';
import { FAULT_LABELS, STATUS_META } from '@/lib/formatters';
import type { FaultType, TelemetryPoint } from '@/types/industrial';

const emptySubscribe = () => () => {};

function useIsClient(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}

const FAULT_BUTTONS: Array<{
  type: Exclude<FaultType, 'none'>;
  label: string;
  icon: typeof Activity;
}> = [
  { type: 'bearing_wear', label: 'Inject Bearing Wear', icon: Activity },
  { type: 'thermal_overload', label: 'Inject Thermal Overload', icon: Flame },
  { type: 'phase_imbalance', label: 'Inject Phase Imbalance', icon: Zap },
];

interface SensorChartCardProps {
  title: string;
  data: TelemetryPoint[];
  dataKey: 'vibrationRms' | 'temperatureC' | 'currentA' | 'rpm';
  unit: string;
  stroke: string;
  baselineValue: number;
  currentValue: number;
  isClient: boolean;
}

function SensorChartCard({
  title,
  data,
  dataKey,
  unit,
  stroke,
  baselineValue,
  currentValue,
  isClient,
}: SensorChartCardProps) {
  const gradientId = useId();

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
          <p className="font-mono text-[11px] text-slate-500">
            Baseline: {baselineValue} {unit}
          </p>
        </div>
        <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-sm font-semibold tabular-nums text-cyan-700">
          {dataKey === 'rpm'
            ? Math.round(currentValue).toLocaleString('en-IN')
            : currentValue.toFixed(dataKey === 'vibrationRms' ? 2 : 1)}{' '}
          <span className="text-[11px] font-normal text-slate-500">{unit}</span>
        </span>
      </div>

      <div className="h-56 w-full min-w-0">
        {isClient ? (
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <AreaChart
              data={data}
              margin={{ top: 8, right: 12, left: -8, bottom: 0 }}
            >
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={stroke} stopOpacity={0.22} />
                  <stop offset="95%" stopColor={stroke} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" />
              <XAxis
                dataKey="timestamp"
                stroke="#94a3b8"
                tick={{ fill: '#475569', fontSize: 10 }}
                minTickGap={24}
              />
              <YAxis
                stroke="#94a3b8"
                tick={{ fill: '#475569', fontSize: 10 }}
                domain={['auto', 'auto']}
                width={52}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#ffffff',
                  borderColor: '#cbd5e1',
                  borderRadius: '8px',
                  fontSize: '12px',
                  color: '#0f172a',
                  boxShadow: '0 4px 12px rgba(15, 23, 42, 0.08)',
                }}
                labelStyle={{ color: '#475569', fontFamily: 'monospace' }}
                itemStyle={{ fontFamily: 'monospace' }}
              />
              <ReferenceLine
                y={baselineValue}
                stroke="#64748b"
                strokeDasharray="4 4"
                label={{
                  value: 'Baseline',
                  position: 'insideTopRight',
                  fill: '#475569',
                  fontSize: 10,
                }}
              />
              <Area
                type="monotone"
                dataKey={dataKey}
                name={`${title} (${unit})`}
                stroke={stroke}
                strokeWidth={2}
                fill={`url(#${gradientId})`}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full items-center justify-center rounded-lg border border-slate-200 bg-slate-50 font-mono text-xs text-slate-400">
            Initializing telemetry stream...
          </div>
        )}
      </div>
    </div>
  );
}

export function LiveTelemetryView() {
  const {
    machines,
    selectedMachine,
    setSelectedMachineId,
    triggerFault,
    resetMachine,
  } = useFleet();

  const isClient = useIsClient();
  const zGradientId = useId();

  const data = selectedMachine.telemetry;
  const latest = data[data.length - 1] ?? {
    timestamp: 'Baseline',
    vibrationRms: selectedMachine.baseline.vibrationRms,
    temperatureC: selectedMachine.baseline.temperatureC,
    currentA: selectedMachine.baseline.currentA,
    rpm: selectedMachine.baseline.rpm,
    zScore: 0,
  };

  const statusMeta = STATUS_META[selectedMachine.status];
  const activeFaultType = selectedMachine.activeFault?.type ?? 'none';
  const analysis = selectedMachine.lastAnalysis;

  const sensorCards: Array<Omit<SensorChartCardProps, 'data' | 'isClient'>> = [
    {
      title: 'Vibration (mm/s RMS)',
      dataKey: 'vibrationRms',
      unit: 'mm/s',
      stroke: '#0891b2',
      baselineValue: selectedMachine.baseline.vibrationRms,
      currentValue: latest.vibrationRms,
    },
    {
      title: 'Core Temperature (°C)',
      dataKey: 'temperatureC',
      unit: '°C',
      stroke: '#ea580c',
      baselineValue: selectedMachine.baseline.temperatureC,
      currentValue: latest.temperatureC,
    },
    {
      title: 'Motor Current (A)',
      dataKey: 'currentA',
      unit: 'A',
      stroke: '#7c3aed',
      baselineValue: selectedMachine.baseline.currentA,
      currentValue: latest.currentA,
    },
    {
      title: 'Spindle / Shaft Speed (RPM)',
      dataKey: 'rpm',
      unit: 'RPM',
      stroke: '#059669',
      baselineValue: selectedMachine.baseline.rpm,
      currentValue: latest.rpm,
    },
  ];

  return (
    <section aria-label="Live Telemetry Charts" className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
        <p className="mb-3 text-xs text-slate-600">
          See live machine vitals and spot unusual spikes before parts break.
        </p>
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="space-y-2">
            <p className="font-mono text-[11px] uppercase tracking-wider text-slate-500">
              Select Telemetry Channel
            </p>
            <div className="flex flex-wrap gap-2">
              {machines.map((machine) => {
                const isSelected = machine.id === selectedMachine.id;
                const dot = STATUS_META[machine.status].dotClass;
                return (
                  <button
                    key={machine.id}
                    type="button"
                    onClick={() => setSelectedMachineId(machine.id)}
                    className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 font-mono text-xs font-medium transition-colors ${
                      isSelected
                        ? 'border-cyan-500 bg-cyan-50 text-cyan-900'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:text-slate-900'
                    }`}
                  >
                    <span className={`h-2 w-2 rounded-full ${dot}`} />
                    <span>{machine.id}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2 xl:text-right">
            <p className="font-mono text-[11px] uppercase tracking-wider text-slate-500">
              Live Fault Controls ({FAULT_LABELS[activeFaultType]})
            </p>
            <div className="flex flex-wrap gap-2 xl:justify-end">
              {FAULT_BUTTONS.map((btn) => {
                const Icon = btn.icon;
                const isActive = activeFaultType === btn.type;
                return (
                  <button
                    key={btn.type}
                    type="button"
                    onClick={() => triggerFault(selectedMachine.id, btn.type)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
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
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-100"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Service &amp; Reset</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-base font-semibold text-slate-900">
                Composite Z-Score Anomaly Stream — {selectedMachine.id} (
                {selectedMachine.name})
              </h2>
              <span
                className={`rounded-full border px-2.5 py-0.5 font-mono text-xs font-medium ${statusMeta.badgeClass}`}
              >
                {statusMeta.label} • z={latest.zScore.toFixed(2)}σ
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Rolling 20-sample Z-score vs. Watch (2.0σ) and Critical (3.5σ) alarm thresholds ({data.length} buffered points).
            </p>
          </div>
        </div>

        <div className="h-64 w-full min-w-0">
          {isClient ? (
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <AreaChart
                data={data}
                margin={{ top: 10, right: 16, left: -8, bottom: 0 }}
              >
                <defs>
                  <linearGradient id={zGradientId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0891b2" stopOpacity={0.26} />
                    <stop offset="95%" stopColor="#0891b2" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" />
                <XAxis
                  dataKey="timestamp"
                  stroke="#94a3b8"
                  tick={{ fill: '#475569', fontSize: 11 }}
                  minTickGap={24}
                />
                <YAxis
                  stroke="#94a3b8"
                  tick={{ fill: '#475569', fontSize: 11 }}
                  domain={[0, (dataMax: number) => Math.max(4.5, Math.ceil(dataMax + 0.5))]}
                  width={44}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#ffffff',
                    borderColor: '#cbd5e1',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#0f172a',
                    boxShadow: '0 4px 12px rgba(15, 23, 42, 0.08)',
                  }}
                  labelStyle={{ color: '#475569', fontFamily: 'monospace' }}
                  itemStyle={{ fontFamily: 'monospace' }}
                />
                <ReferenceLine
                  y={2.0}
                  stroke="#d97706"
                  strokeDasharray="5 5"
                  label={{
                    value: 'Watch Threshold (2.0σ)',
                    position: 'insideTopRight',
                    fill: '#b45309',
                    fontSize: 11,
                  }}
                />
                <ReferenceLine
                  y={3.5}
                  stroke="#e11d48"
                  strokeDasharray="5 5"
                  label={{
                    value: 'Critical Threshold (3.5σ)',
                    position: 'insideTopRight',
                    fill: '#be123c',
                    fontSize: 11,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="zScore"
                  name="Composite Z-Score (σ)"
                  stroke="#0891b2"
                  strokeWidth={2.25}
                  fill={`url(#${zGradientId})`}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center rounded-lg border border-slate-200 bg-slate-50 font-mono text-xs text-slate-400">
              Initializing anomaly chart...
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {sensorCards.map((card) => (
          <SensorChartCard
            key={card.dataKey}
            {...card}
            data={data}
            isClient={isClient}
          />
        ))}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-4 font-mono text-xs">
            <div>
              <span className="text-slate-500">Availability: </span>
              <span className="font-semibold text-slate-900">
                {selectedMachine.oee.availability.toFixed(1)}%
              </span>
            </div>
            <div>
              <span className="text-slate-500">Performance: </span>
              <span className="font-semibold text-slate-900">
                {selectedMachine.oee.performance.toFixed(1)}%
              </span>
            </div>
            <div>
              <span className="text-slate-500">Quality: </span>
              <span className="font-semibold text-slate-900">
                {selectedMachine.oee.quality.toFixed(1)}%
              </span>
            </div>
            <div>
              <span className="text-slate-500">Overall OEE: </span>
              <span className="font-semibold text-cyan-700">
                {selectedMachine.oee.overall.toFixed(1)}%
              </span>
            </div>
            <div>
              <span className="text-slate-500">RUL: </span>
              <span className={`font-semibold ${statusMeta.textClass}`}>
                {selectedMachine.rulHours} hrs
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded border border-cyan-200 bg-cyan-50 px-2 py-0.5 font-mono font-semibold text-cyan-800">
              {analysis?.diagnosticCode ?? 'NOM-000'}
            </span>
            <span className="text-slate-600">
              {analysis?.explanation ??
                'All telemetry channels operating within nominal baseline tolerances.'}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

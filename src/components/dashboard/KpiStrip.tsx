'use client';

import {
  AlertTriangle,
  ArrowRight,
  Gauge,
  IndianRupee,
  ShieldCheck,
} from 'lucide-react';
import { useFleet } from '@/context/FleetContext';
import { formatInr } from '@/lib/formatters';

export function KpiStrip() {
  const { machines, workOrders, verifiedSavingsInr, setActiveTab } = useFleet();

  const totalCount = machines.length;
  const avgOee =
    totalCount > 0
      ? machines.reduce((sum, m) => sum + m.oee.overall, 0) / totalCount
      : 0;

  const healthyCount = machines.filter((m) => m.status === 'healthy').length;
  const atRiskCount = totalCount - healthyCount;

  const activeWorkOrders = workOrders.filter(
    (wo) => wo.status === 'open' || wo.status === 'in_progress',
  );
  const criticalOrdersCount = activeWorkOrders.filter(
    (wo) => wo.severity === 'critical',
  ).length;
  const watchOrdersCount = activeWorkOrders.filter(
    (wo) => wo.severity === 'watch',
  ).length;

  const activePreventionInr = machines.reduce((sum, m) => {
    if (m.lastAnalysis) {
      return sum + m.lastAnalysis.estimatedLossPreventedInr;
    }
    if (m.status === 'critical') return sum + m.hourlyDowntimeCostInr * 11;
    if (m.status === 'watch') return sum + m.hourlyDowntimeCostInr * 6.5;
    return sum;
  }, 0);

  const totalPreventionInr = activePreventionInr + verifiedSavingsInr;

  return (
    <section
      aria-label="Factory Summary"
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
    >
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-slate-500">
            Plant Efficiency (OEE)
          </span>
          <Gauge className="h-4 w-4 text-cyan-600" />
        </div>
        <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900">
          {avgOee.toFixed(1)}%
        </p>
        <p className="mt-1 text-xs text-slate-500">Target: 85%</p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-slate-500">
            Machine Health
          </span>
          <ShieldCheck className="h-4 w-4 text-emerald-600" />
        </div>
        <p className="mt-2 text-lg font-bold text-slate-900 sm:text-xl">
          <span className="text-emerald-700">{healthyCount} Healthy</span>
          <span className="mx-1.5 text-slate-300">•</span>
          <span className={atRiskCount > 0 ? 'text-amber-700' : 'text-slate-600'}>
            {atRiskCount} Need Attention
          </span>
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Across {totalCount} monitored machines
        </p>
      </div>

      <button
        type="button"
        onClick={() => setActiveTab('work-orders')}
        className="group rounded-xl border border-slate-200 bg-white p-4 text-left shadow-2xs transition-all hover:border-cyan-300 hover:shadow-sm"
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-slate-500">
            Active Alerts
          </span>
          <AlertTriangle className="h-4 w-4 text-rose-600" />
        </div>
        <div className="mt-2 flex items-baseline justify-between">
          <p className="font-mono text-2xl font-bold tabular-nums text-slate-900">
            {activeWorkOrders.length}
          </p>
          <span className="inline-flex items-center gap-1 text-xs font-medium text-cyan-700 opacity-80 group-hover:opacity-100">
            <span>View Tickets</span>
            <ArrowRight className="h-3 w-3" />
          </span>
        </div>
        <p className="mt-1 text-xs text-slate-500">
          <span className="font-medium text-rose-700">
            {criticalOrdersCount} Critical
          </span>
          <span className="mx-1.5 text-slate-300">•</span>
          <span className="font-medium text-amber-700">
            {watchOrdersCount} Needs Check
          </span>
        </p>
      </button>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-slate-500">
            Money Saved (Est.)
          </span>
          <IndianRupee className="h-4 w-4 text-emerald-600" />
        </div>
        <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-emerald-700">
          {formatInr(totalPreventionInr)}
        </p>
        <p className="mt-1 text-xs text-slate-500">
          {verifiedSavingsInr > 0
            ? `${formatInr(verifiedSavingsInr)} verified after repairs`
            : 'Estimated breakdown loss prevented'}
        </p>
      </div>
    </section>
  );
}

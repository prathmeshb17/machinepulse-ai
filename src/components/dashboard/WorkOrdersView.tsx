'use client';

import { useState } from 'react';
import {
  Activity,
  Bot,
  CheckCircle2,
  ClipboardList,
  Clock,
  Package,
  Truck,
  Users,
} from 'lucide-react';
import { useFleet } from '@/context/FleetContext';
import { formatInr } from '@/lib/formatters';
import type { WorkOrder } from '@/types/industrial';

type FilterStatus = 'all' | WorkOrder['status'];

const FILTER_OPTIONS: Array<{ id: FilterStatus; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'open', label: 'Open' },
  { id: 'in_progress', label: 'In Progress' },
  { id: 'resolved', label: 'Resolved' },
];

const WORK_ORDER_STATUS_BADGE: Record<
  WorkOrder['status'],
  { label: string; className: string }
> = {
  open: {
    label: 'Open',
    className: 'border-rose-200 bg-rose-50 text-rose-700',
  },
  in_progress: {
    label: 'In Progress',
    className: 'border-amber-200 bg-amber-50 text-amber-800',
  },
  resolved: {
    label: 'Resolved',
    className: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  },
};

export function WorkOrdersView() {
  const {
    machines,
    workOrders,
    spareParts,
    dispatchWorkOrder,
    resolveWorkOrder,
    inspectTelemetry,
    openInCopilot,
    setActiveTab,
  } = useFleet();

  const [filter, setFilter] = useState<FilterStatus>('all');

  const filteredOrders =
    filter === 'all'
      ? workOrders
      : workOrders.filter((order) => order.status === filter);

  const counts: Record<FilterStatus, number> = {
    all: workOrders.length,
    open: workOrders.filter((o) => o.status === 'open').length,
    in_progress: workOrders.filter((o) => o.status === 'in_progress').length,
    resolved: workOrders.filter((o) => o.status === 'resolved').length,
  };

  return (
    <section aria-label="Automated Work Order Triage" className="space-y-4">
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-cyan-200 bg-cyan-50 text-cyan-700">
            <ClipboardList className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Work Orders &amp; Repair Dispatch
            </h2>
            <p className="text-xs text-slate-500">
              Repair tickets automatically created when a machine needs attention—matched with teams and spare parts.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {FILTER_OPTIONS.map((option) => {
            const isActive = filter === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => setFilter(option.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                  isActive
                    ? 'border-cyan-300 bg-cyan-50 text-cyan-900'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:text-slate-900'
                }`}
              >
                <span>{option.label}</span>
                <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] text-slate-700">
                  {counts[option.id]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {filteredOrders.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-10 text-center shadow-2xs">
          <ClipboardList className="h-10 w-10 text-slate-300" />
          <h3 className="mt-3 text-base font-semibold text-slate-900">
            No Work Orders in This Queue
          </h3>
          <p className="mt-1 max-w-md text-xs text-slate-500">
            All filtered queues are clear. Jump to Live Telemetry to inject a simulated fault and watch automated SLA routing in action.
          </p>
          <button
            type="button"
            onClick={() => setActiveTab('live-telemetry')}
            className="mt-4 inline-flex items-center gap-2 rounded-lg border border-cyan-600 bg-cyan-600 px-4 py-2 text-xs font-medium text-white hover:bg-cyan-700"
          >
            <Activity className="h-4 w-4" />
            <span>Open Live Telemetry</span>
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredOrders.map((order) => {
            const machine = machines.find((m) => m.id === order.machineId);
            const part = spareParts.find((p) => p.name === order.requiredPart);
            const isCritical = order.severity === 'critical';
            const statusBadge = WORK_ORDER_STATUS_BADGE[order.status];

            const stockTone =
              !part || part.stockQty === 0
                ? 'border-rose-200 bg-rose-50 text-rose-700'
                : part.stockQty <= part.reorderLevel
                  ? 'border-amber-200 bg-amber-50 text-amber-800'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-700';

            const stockText =
              !part || part.stockQty === 0
                ? 'Out of Stock'
                : part.stockQty <= part.reorderLevel
                  ? `Low Stock (${part.stockQty})`
                  : `In Stock (${part.stockQty})`;

            return (
              <article
                key={order.id}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs transition-colors hover:border-slate-300"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-cyan-700">
                        {order.id}
                      </span>
                      <span className="text-sm font-semibold text-slate-900">
                        {order.machineId} — {order.machineName}
                      </span>
                      {machine ? (
                        <span className="rounded border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                          {machine.zone}
                        </span>
                      ) : null}
                      <span
                        className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold uppercase ${
                          isCritical
                            ? 'border-rose-200 bg-rose-50 text-rose-700'
                            : 'border-amber-200 bg-amber-50 text-amber-800'
                        }`}
                      >
                        {order.severity}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-medium ${
                          isCritical
                            ? 'border-rose-200 bg-rose-50 text-rose-700'
                            : 'border-amber-200 bg-amber-50 text-amber-800'
                        }`}
                      >
                        <Clock className="h-3 w-3" />
                        SLA: {order.slaHours}h
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${statusBadge.className}`}
                      >
                        {statusBadge.label}
                      </span>
                    </div>

                    <p className="text-xs leading-relaxed text-slate-600">
                      {order.issueSummary}
                    </p>

                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1.5">
                        <Users className="h-3.5 w-3.5 text-cyan-600" />
                        <span className="font-medium text-slate-700">
                          {order.assignedTeam}
                        </span>
                      </span>
                      <span className="text-slate-300">|</span>
                      <span className="inline-flex items-center gap-1.5">
                        <Package className="h-3.5 w-3.5 text-cyan-600" />
                        <span className="font-medium text-slate-800">
                          {order.requiredPart}
                        </span>
                        <span
                          className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${stockTone}`}
                        >
                          {stockText}
                        </span>
                      </span>
                      <span className="text-slate-300">|</span>
                      <span>
                        Est. Loss Prevented:{' '}
                        <strong className="font-mono text-emerald-700">
                          {formatInr(order.estimatedLossPreventedInr)}
                        </strong>
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 lg:shrink-0 lg:justify-end">
                    {order.status === 'open' ? (
                      <button
                        type="button"
                        onClick={() => dispatchWorkOrder(order.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 transition-colors hover:bg-amber-100"
                      >
                        <Truck className="h-3.5 w-3.5 text-amber-700" />
                        <span>Dispatch Team &amp; Reserve Part</span>
                      </button>
                    ) : null}

                    {order.status === 'in_progress' ? (
                      <button
                        type="button"
                        onClick={() => resolveWorkOrder(order.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 transition-colors hover:bg-emerald-100"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                        <span>Mark Resolved &amp; Service Machine</span>
                      </button>
                    ) : null}

                    <button
                      type="button"
                      onClick={() => inspectTelemetry(order.machineId)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-cyan-300 hover:bg-cyan-50 hover:text-cyan-900"
                    >
                      <Activity className="h-3.5 w-3.5 text-cyan-600" />
                      <span>Inspect Telemetry</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openInCopilot(order.machineId)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-cyan-300 hover:bg-cyan-50 hover:text-cyan-900"
                    >
                      <Bot className="h-3.5 w-3.5 text-cyan-600" />
                      <span>Open in AI Copilot</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

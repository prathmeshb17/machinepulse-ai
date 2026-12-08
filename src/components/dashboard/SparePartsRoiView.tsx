'use client';

import {
  AlertCircle,
  CheckCircle2,
  IndianRupee,
  Package,
  Plus,
  TrendingUp,
  Wrench,
  XCircle,
} from 'lucide-react';
import { useFleet } from '@/context/FleetContext';
import { formatInr } from '@/lib/formatters';

export function SparePartsRoiView() {
  const {
    spareParts,
    verifiedSavingsInr,
    partsSpendInr,
    restockSparePart,
    machines,
  } = useFleet();

  const netSavingsInr = verifiedSavingsInr - partsSpendInr;
  const roiLabel =
    partsSpendInr > 0 && verifiedSavingsInr > 0
      ? `${(verifiedSavingsInr / partsSpendInr).toFixed(1)}x ROI`
      : verifiedSavingsInr > 0
        ? 'Infinite ROI'
        : 'Awaiting Dispatch';

  const activePipelineInr = machines.reduce(
    (sum, m) => sum + (m.lastAnalysis?.estimatedLossPreventedInr ?? 0),
    0,
  );
  const lowOrEmptyCount = spareParts.filter(
    (p) => p.stockQty <= p.reorderLevel,
  ).length;
  const totalInventoryValue = spareParts.reduce(
    (sum, p) => sum + p.stockQty * p.unitCostInr,
    0,
  );

  return (
    <section aria-label="Spare Parts & Financial ROI" className="space-y-5">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Cumulative Downtime Loss Prevented
            </span>
            <IndianRupee className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-emerald-700">
            {formatInr(verifiedSavingsInr)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Active at-risk pipeline:{' '}
            <span className="font-mono font-medium text-cyan-700">
              {formatInr(activePipelineInr)}
            </span>
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Preventive Spare Parts Cost
            </span>
            <Wrench className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {formatInr(partsSpendInr)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Storeroom valuation:{' '}
            <span className="font-mono font-medium text-slate-800">
              {formatInr(totalInventoryValue)}
            </span>
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Net Plant Savings &amp; ROI Multiplier
            </span>
            <TrendingUp className="h-4 w-4 text-cyan-600" />
          </div>
          <p
            className={`mt-2 font-mono text-2xl font-bold tabular-nums ${
              netSavingsInr >= 0 ? 'text-cyan-700' : 'text-amber-700'
            }`}
          >
            {formatInr(netSavingsInr)}
          </p>
          <p className="mt-1 font-mono text-xs font-medium text-emerald-700">
            {roiLabel}
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-cyan-200 bg-cyan-50 text-cyan-700">
            <Package className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Spare Parts &amp; Money Saved
            </h2>
            <p className="text-xs text-slate-500">
              Track storeroom spare parts and total rupees saved by fixing issues early.
            </p>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
          <span className="text-slate-500">Low / Out-of-Stock SKUs: </span>
          <span className="font-mono font-semibold text-amber-700">
            {lowOrEmptyCount}
          </span>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                <th className="px-4 py-3 font-medium">SKU</th>
                <th className="px-4 py-3 font-medium">Component Name</th>
                <th className="px-4 py-3 text-right font-medium">Current Stock</th>
                <th className="px-4 py-3 text-right font-medium">Reorder Lvl</th>
                <th className="px-4 py-3 text-right font-medium">Unit Cost</th>
                <th className="px-4 py-3 font-medium">Stock Status</th>
                <th className="px-4 py-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {spareParts.map((part) => {
                const isOut = part.stockQty === 0;
                const isLow = part.stockQty > 0 && part.stockQty <= part.reorderLevel;

                return (
                  <tr
                    key={part.id}
                    className="transition-colors hover:bg-slate-50"
                  >
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-cyan-700">
                      {part.sku}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {part.name}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-slate-900">
                      {part.stockQty}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-500">
                      {part.reorderLevel}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                      {formatInr(part.unitCostInr)}
                    </td>
                    <td className="px-4 py-3">
                      {isOut ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-700">
                          <XCircle className="h-3.5 w-3.5" />
                          Out of Stock
                        </span>
                      ) : isLow ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                          <AlertCircle className="h-3.5 w-3.5" />
                          Low Stock — Reorder
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          In Stock
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => restockSparePart(part.id, 5)}
                        className="inline-flex items-center gap-1 rounded-lg border border-cyan-200 bg-cyan-50 px-2.5 py-1 font-mono text-xs font-medium text-cyan-800 transition-colors hover:bg-cyan-100"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>+5 Restock</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

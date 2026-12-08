'use client';

import {
  Activity,
  Bot,
  ClipboardList,
  Cpu,
  Database,
  LayoutGrid,
  Package,
  X,
} from 'lucide-react';
import { useFleet, type NavTabId } from '@/context/FleetContext';
import type { PersistenceMode } from '@/types/industrial';

const DB_MODE_LABEL: Record<PersistenceMode, string> = {
  supabase: 'DB: Cloud Postgres',
  upstash: 'DB: Cloud Redis',
  'local-file': 'DB: Local File Sync',
  'browser-local': 'DB: Browser Storage',
};

const NAV_ITEMS: Array<{
  id: NavTabId;
  label: string;
  icon: typeof LayoutGrid;
}> = [
  { id: 'floor-overview', label: 'Floor Overview', icon: LayoutGrid },
  { id: 'live-telemetry', label: 'Live Telemetry', icon: Activity },
  { id: 'work-orders', label: 'Work Orders', icon: ClipboardList },
  { id: 'spare-parts', label: 'Spare Parts & ROI', icon: Package },
  { id: 'ai-copilot', label: 'AI Copilot', icon: Bot },
];

export function Sidebar() {
  const {
    activeTab,
    setActiveTab,
    machines,
    workOrders,
    spareParts,
    isSimulating,
    simulationSpeed,
    dbMode,
    isMobileNavOpen,
    setMobileNavOpen,
  } = useFleet();

  const alertCount = machines.filter((m) => m.status !== 'healthy').length;
  const activeWorkOrdersCount = workOrders.filter(
    (wo) => wo.status === 'open' || wo.status === 'in_progress',
  ).length;
  const lowStockCount = spareParts.filter(
    (p) => p.stockQty <= p.reorderLevel,
  ).length;

  const navContent = (
    <div className="flex h-full flex-col bg-white">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-cyan-200 bg-cyan-50 text-cyan-700">
            <Cpu className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-semibold tracking-tight text-slate-900">
              MachinePulse
            </p>
            <p className="text-[11px] font-medium text-slate-500">
              Plant IN-01 • Live Monitor
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          aria-label="Close navigation menu"
          className="rounded-lg border border-slate-200 bg-slate-50 p-1.5 text-slate-500 hover:text-slate-900 lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav
        aria-label="Primary Navigation"
        className="flex flex-1 flex-col gap-1.5 p-3"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          const badge =
            item.id === 'floor-overview' && alertCount > 0
              ? {
                  text: String(alertCount),
                  tone: 'bg-rose-50 text-rose-700 border-rose-200',
                }
              : item.id === 'work-orders' && activeWorkOrdersCount > 0
                ? {
                    text: String(activeWorkOrdersCount),
                    tone: 'bg-rose-50 text-rose-700 border-rose-200',
                  }
                : item.id === 'spare-parts' && lowStockCount > 0
                  ? {
                      text: `${lowStockCount} Low`,
                      tone: 'bg-amber-50 text-amber-800 border-amber-200',
                    }
                  : null;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex items-center justify-between gap-2.5 rounded-lg border px-3 py-2.5 text-left text-sm font-medium transition-colors ${
                isActive
                  ? 'border-cyan-200 bg-cyan-50 text-cyan-800'
                  : 'border-transparent text-slate-600 hover:border-slate-200 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon
                  className={`h-4 w-4 ${
                    isActive ? 'text-cyan-600' : 'text-slate-400'
                  }`}
                />
                <span>{item.label}</span>
              </span>
              {badge ? (
                <span
                  className={`rounded border px-1.5 py-0.5 font-mono text-[10px] leading-none ${badge.tone}`}
                >
                  {badge.text}
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-slate-200 p-4">
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <p className="text-[11px] font-medium text-slate-500">
            Factory Connection
          </p>
          <div className="mt-1.5 flex items-center gap-2">
            <span
              className={`h-2 w-2 rounded-full ${
                isSimulating ? 'animate-pulse bg-emerald-500' : 'bg-cyan-600'
              }`}
            />
            <span className="text-xs font-medium text-slate-700">
              {isSimulating
                ? `Streaming at ${simulationSpeed}x`
                : `${machines.length} Machines Connected`}
            </span>
          </div>
          <div className="mt-2 flex items-center gap-1.5 border-t border-slate-200 pt-2 text-[11px] text-slate-500">
            <Database className="h-3 w-3 text-cyan-600" />
            <span className="font-mono">{DB_MODE_LABEL[dbMode]}</span>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden w-64 shrink-0 border-r border-slate-200 lg:block">
        {navContent}
      </aside>

      {isMobileNavOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            aria-hidden="true"
            onClick={() => setMobileNavOpen(false)}
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] border-r border-slate-200 shadow-2xl">
            {navContent}
          </aside>
        </div>
      ) : null}
    </>
  );
}

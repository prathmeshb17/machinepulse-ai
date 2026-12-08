'use client';

import { CheckCircle2, CircleDot, Sparkles, X } from 'lucide-react';
import { useFleet, type NavTabId } from '@/context/FleetContext';

export function JudgeDemoBanner() {
  const {
    judgeDemoActive,
    exitJudgeDemo,
    machines,
    workOrders,
    verifiedSavingsInr,
    demoStepVisitedWorkOrders,
    demoStepDiagnosed,
    activeTab,
    setActiveTab,
    setSelectedMachineId,
  } = useFleet();

  if (!judgeDemoActive) {
    return null;
  }

  const cnc = machines.find((m) => m.id === 'CNC-01');
  const cncOrder = workOrders.find(
    (wo) =>
      wo.machineId === 'CNC-01' &&
      (wo.status === 'open' || wo.status === 'in_progress'),
  );
  const cncResolvedOrder = workOrders.find(
    (wo) => wo.machineId === 'CNC-01' && wo.status === 'resolved',
  );

  const step4Done =
    Boolean(cncResolvedOrder) || (verifiedSavingsInr > 0 && cnc?.status === 'healthy');
  const step1Done = cnc?.status === 'critical' || step4Done;
  const step2Done =
    (demoStepVisitedWorkOrders &&
      Boolean(cncOrder?.severity === 'critical')) ||
    cncOrder?.status === 'in_progress' ||
    step4Done;
  const step3Done = demoStepDiagnosed || step4Done;

  const steps: Array<{
    num: number;
    label: string;
    tab: NavTabId;
    cta: string;
    done: boolean;
  }> = [
    {
      num: 1,
      label: 'Watch Live Telemetry cross 2.0σ → 3.5σ',
      tab: 'live-telemetry',
      cta: 'Live Telemetry',
      done: step1Done,
    },
    {
      num: 2,
      label: 'Inspect Auto-Generated Critical Work Order & SLA',
      tab: 'work-orders',
      cta: 'Work Orders',
      done: step2Done,
    },
    {
      num: 3,
      label: 'Run AI Root-Cause Diagnosis & Interactive SOP',
      tab: 'ai-copilot',
      cta: 'AI Copilot',
      done: step3Done,
    },
    {
      num: 4,
      label: 'Resolve Ticket & Verify ₹ Downtime ROI',
      tab: 'spare-parts',
      cta: 'Spare Parts & ROI',
      done: step4Done,
    },
  ];

  const completedSteps = steps.filter((s) => s.done).length;

  const handleJump = (tab: NavTabId) => {
    setSelectedMachineId('CNC-01');
    setActiveTab(tab);
  };

  return (
    <aside
      aria-label="Judge Demo Walkthrough"
      className="fixed inset-x-0 bottom-3 z-40 mx-auto w-[calc(100%-1.5rem)] max-w-6xl rounded-xl border border-cyan-300 bg-white/95 p-3 shadow-2xl backdrop-blur-md"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-cyan-600" />
          <span className="text-xs font-semibold text-slate-900">
            Guided Demo (CNC-01 Bearing Wear @ 2.5x Speed)
          </span>
          <span className="rounded-full border border-cyan-200 bg-cyan-50 px-2 py-0.5 font-mono text-[10px] font-medium text-cyan-800">
            {completedSteps}/4 Completed
          </span>
        </div>

        <button
          type="button"
          onClick={exitJudgeDemo}
          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900"
        >
          <X className="h-3 w-3" />
          <span>Exit Demo</span>
        </button>
      </div>

      <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((step) => {
          const isCurrentTab = activeTab === step.tab;
          return (
            <button
              key={step.num}
              type="button"
              onClick={() => handleJump(step.tab)}
              className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors ${
                step.done
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : isCurrentTab
                    ? 'border-cyan-400 bg-cyan-50 text-cyan-950'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-slate-100'
              }`}
            >
              {step.done ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              ) : (
                <CircleDot
                  className={`mt-0.5 h-4 w-4 shrink-0 ${
                    isCurrentTab ? 'text-cyan-600' : 'text-slate-400'
                  }`}
                />
              )}
              <div className="min-w-0">
                <p className="font-mono text-[10px] font-medium uppercase tracking-wider text-slate-500">
                  Step {step.num} • {step.cta}
                </p>
                <p className="mt-0.5 text-[11px] font-medium leading-snug">
                  {step.label}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </aside>
  );
}

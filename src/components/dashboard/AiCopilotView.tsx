'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Activity,
  AlertTriangle,
  Bot,
  CalendarClock,
  CheckCircle2,
  CheckSquare,
  Clock,
  Download,
  Flame,
  Gauge,
  Loader2,
  Send,
  ShieldAlert,
  Sparkles,
  Square,
  Wrench,
  Zap,
} from 'lucide-react';
import { useFleet } from '@/context/FleetContext';
import { getLatestTelemetry } from '@/lib/engine';
import { STATUS_META } from '@/lib/formatters';
import type {
  CopilotEngineSource,
  CopilotMessage,
  DiagnosticReport,
} from '@/types/industrial';

const INDUSTRIAL_QUICK_PROMPTS = [
  'Can this machine finish a 2-hour batch safely?',
  'Which machine has the highest ₹ downtime risk right now?',
  'What spare parts and shift actions should I prioritize?',
] as const;

const DEVICE_QUICK_PROMPTS = [
  'Why is my battery draining fast or device running warm?',
  'How is my device health right now?',
  'Which factory machine has the highest ₹ risk?',
] as const;

const ENGINE_BADGE: Record<
  CopilotEngineSource,
  { label: string; className: string }
> = {
  gemini: {
    label: 'Live Gemini AI',
    className: 'border-cyan-200 bg-cyan-50 text-cyan-800',
  },
  groq: {
    label: 'Live Groq AI',
    className: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  },
  'edge-fallback': {
    label: 'Edge Rule Engine (Offline Safe)',
    className: 'border-amber-200 bg-amber-50 text-amber-800',
  },
};

function formatNowClock(): string {
  return new Date().toTimeString().slice(0, 8);
}

export function AiCopilotView() {
  const {
    machines,
    workOrders,
    spareParts,
    selectedMachine,
    setSelectedMachineId,
    triggerFault,
    resolveWorkOrder,
    resetMachine,
    markDemoDiagnosisRun,
    setActiveTab,
  } = useFleet();

  const [reportsByMachine, setReportsByMachine] = useState<
    Record<string, DiagnosticReport>
  >({});
  const [checkedStepsByMachine, setCheckedStepsByMachine] = useState<
    Record<string, number[]>
  >({});
  const [resolvedBannerByMachine, setResolvedBannerByMachine] = useState<
    Record<string, { title: string; completedAt: string }>
  >({});
  const [isDiagnosing, setIsDiagnosing] = useState<boolean>(false);
  const [diagnoseError, setDiagnoseError] = useState<string | null>(null);

  const [messages, setMessages] = useState<CopilotMessage[]>([]);
  const [chatInput, setChatInput] = useState<string>('');
  const [isChatLoading, setIsChatLoading] = useState<boolean>(false);
  const nextMsgIdRef = useRef<number>(1);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isChatLoading]);

  const latest = getLatestTelemetry(selectedMachine);
  const statusMeta = STATUS_META[selectedMachine.status];
  const isPersonalDevice =
    selectedMachine.id === 'HOST-PC' ||
    /android|iphone|ipad|mobile|laptop|browser|system monitor/i.test(
      `${selectedMachine.name} ${selectedMachine.type} ${selectedMachine.zone}`,
    );
  const quickPrompts = isPersonalDevice
    ? DEVICE_QUICK_PROMPTS
    : INDUSTRIAL_QUICK_PROMPTS;
  const activeWorkOrder = workOrders.find(
    (wo) =>
      wo.machineId === selectedMachine.id &&
      (wo.status === 'open' || wo.status === 'in_progress'),
  );

  const currentReport = reportsByMachine[selectedMachine.id];
  const checkedSteps = checkedStepsByMachine[selectedMachine.id] ?? [];
  const totalSteps = currentReport?.repairChecklist.length ?? 0;
  const completedCount = checkedSteps.length;
  const allStepsChecked = totalSteps > 0 && completedCount === totalSteps;

  const handleRunDiagnosis = async () => {
    setIsDiagnosing(true);
    setDiagnoseError(null);
    const targetMachineId = selectedMachine.id;

    try {
      const response = await fetch('/api/copilot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'diagnose',
          machine: selectedMachine,
          activeWorkOrder,
        }),
      });

      if (!response.ok) {
        throw new Error(`Diagnosis request failed (${response.status})`);
      }

      const data = (await response.json()) as { report?: DiagnosticReport };
      if (!data.report) {
        throw new Error('Malformed diagnostic payload.');
      }

      setReportsByMachine((prev) => ({
        ...prev,
        [targetMachineId]: data.report!,
      }));
      setCheckedStepsByMachine((prev) => ({
        ...prev,
        [targetMachineId]: [],
      }));
      setResolvedBannerByMachine((prev) => {
        const next = { ...prev };
        delete next[targetMachineId];
        return next;
      });
      markDemoDiagnosisRun();
    } catch (err) {
      setDiagnoseError(
        err instanceof Error ? err.message : 'Unable to generate diagnosis.',
      );
    } finally {
      setIsDiagnosing(false);
    }
  };

  const toggleStep = (stepNumber: number) => {
    setCheckedStepsByMachine((prev) => {
      const existing = prev[selectedMachine.id] ?? [];
      const next = existing.includes(stepNumber)
        ? existing.filter((s) => s !== stepNumber)
        : [...existing, stepNumber];
      return {
        ...prev,
        [selectedMachine.id]: next,
      };
    });
  };

  const handleCompleteSopAndResolve = () => {
    const completedTitle =
      currentReport?.rootCauseTitle ?? 'Preventive Maintenance SOP';

    if (activeWorkOrder) {
      resolveWorkOrder(activeWorkOrder.id);
    } else {
      resetMachine(selectedMachine.id);
    }

    setReportsByMachine((prev) => {
      const next = { ...prev };
      delete next[selectedMachine.id];
      return next;
    });
    setCheckedStepsByMachine((prev) => {
      const next = { ...prev };
      delete next[selectedMachine.id];
      return next;
    });
    setResolvedBannerByMachine((prev) => ({
      ...prev,
      [selectedMachine.id]: {
        title: completedTitle,
        completedAt: formatNowClock(),
      },
    }));
  };

  const handleDownloadSop = () => {
    if (!currentReport) return;
    const lines = [
      `MACHINEPULSE AI — TECHNICIAN MAINTENANCE SOP`,
      `============================================`,
      `Machine: ${selectedMachine.id} — ${selectedMachine.name} (${selectedMachine.zone})`,
      `Generated: ${currentReport.generatedAt}`,
      `Engine: ${ENGINE_BADGE[currentReport.engineSource].label}`,
      `Root Cause: ${currentReport.rootCauseTitle} (${currentReport.confidencePercent}% confidence)`,
      `Required Part: ${currentReport.requiredPart}`,
      `Estimated Repair Time: ${currentReport.estimatedRepairTimeMins} mins`,
      ``,
      `LOTO SAFETY WARNING:`,
      currentReport.safetyLockoutWarning,
      ``,
      `TECHNICAL ANALYSIS:`,
      currentReport.technicalAnalysis,
      ``,
      `REPAIR CHECKLIST:`,
      ...currentReport.repairChecklist.map(
        (s) =>
          `[ ] Step ${s.step} (${s.estimatedMins}m${s.safetyCritical ? ', SAFETY CRITICAL' : ''}): ${s.action}`,
      ),
      ``,
      `SHIFT RESCHEDULING ADVICE:`,
      currentReport.shiftReschedulingAdvice,
    ];

    const blob = new Blob([lines.join('\n')], {
      type: 'text/plain;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${selectedMachine.id.toLowerCase()}-maintenance-sop.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const sendChatQuestion = async (rawQuestion: string) => {
    const question = rawQuestion.trim();
    if (!question || isChatLoading) return;

    const userId = `user-${nextMsgIdRef.current}`;
    nextMsgIdRef.current += 1;
    const userMsg: CopilotMessage = {
      id: userId,
      role: 'user',
      content: question,
      timestamp: formatNowClock(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setChatInput('');
    setIsChatLoading(true);

    try {
      const response = await fetch('/api/copilot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'chat',
          machine: selectedMachine,
          question,
          history: messages.slice(-8).map((m) => ({
            role: m.role,
            content: m.content,
          })),
          machines,
          workOrders,
          spareParts,
        }),
      });

      const data = (await response.json()) as {
        reply?: string;
        engineSource?: CopilotEngineSource;
        error?: string;
      };

      const assistantId = `assistant-${nextMsgIdRef.current}`;
      nextMsgIdRef.current += 1;
      const assistantMsg: CopilotMessage = {
        id: assistantId,
        role: 'assistant',
        content:
          data.reply ??
          data.error ??
          'Unable to process request right now.',
        timestamp: formatNowClock(),
        engineSource: data.engineSource ?? 'edge-fallback',
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch {
      const errorId = `assistant-${nextMsgIdRef.current}`;
      nextMsgIdRef.current += 1;
      setMessages((prev) => [
        ...prev,
        {
          id: errorId,
          role: 'assistant',
          content:
            'Network interruption reaching Copilot API. Please retry in a moment.',
          timestamp: formatNowClock(),
          engineSource: 'edge-fallback',
        },
      ]);
    } finally {
      setIsChatLoading(false);
    }
  };

  const handleChatSubmit = (event: FormEvent) => {
    event.preventDefault();
    void sendChatQuestion(chatInput);
  };

  return (
    <section aria-label="AI Root-Cause & SOP Copilot" className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
        <p className="mb-3 text-xs text-slate-600">
          Get plain-English diagnosis, step-by-step safety checklists, and shift advice.
        </p>
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <label
                htmlFor="copilot-machine-select"
                className="font-mono text-[11px] uppercase tracking-wider text-slate-500"
              >
                Target Asset:
              </label>
              <select
                id="copilot-machine-select"
                value={selectedMachine.id}
                onChange={(e) => setSelectedMachineId(e.target.value)}
                className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 font-mono text-xs font-medium text-slate-900"
              >
                {machines.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.id} — {m.name} ({m.zone})
                  </option>
                ))}
              </select>

              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${statusMeta.badgeClass}`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`}
                />
                {statusMeta.label}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
              <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-slate-700">
                <Activity className="h-3.5 w-3.5 text-cyan-600" />
                Vib: {latest.vibrationRms.toFixed(2)} mm/s
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-slate-700">
                <Flame className="h-3.5 w-3.5 text-amber-600" />
                Temp: {latest.temperatureC.toFixed(1)} °C
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-slate-700">
                <Zap className="h-3.5 w-3.5 text-violet-600" />
                Current: {latest.currentA.toFixed(1)} A
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-slate-700">
                <Gauge className="h-3.5 w-3.5 text-emerald-600" />
                RPM: {Math.round(latest.rpm)} • z={latest.zScore.toFixed(2)}σ
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {selectedMachine.status === 'healthy' ? (
              <button
                type="button"
                onClick={() => triggerFault(selectedMachine.id, 'bearing_wear')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800 transition-colors hover:bg-amber-100"
              >
                <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                <span>Inject Test Fault Here</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => void handleRunDiagnosis()}
              disabled={isDiagnosing}
              className="inline-flex items-center gap-2 rounded-lg border border-cyan-600 bg-cyan-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-cyan-700 disabled:cursor-wait disabled:opacity-60"
            >
              {isDiagnosing ? (
                <Loader2 className="h-4 w-4 animate-spin text-cyan-100" />
              ) : (
                <Sparkles className="h-4 w-4 text-cyan-100" />
              )}
              <span>
                {isDiagnosing
                  ? 'Analyzing Telemetry...'
                  : 'Run AI Root-Cause Diagnosis'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {diagnoseError ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
          {diagnoseError}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="space-y-4 xl:col-span-7">
          {!currentReport ? (
            resolvedBannerByMachine[selectedMachine.id] &&
            selectedMachine.status === 'healthy' ? (
              <div className="flex min-h-[420px] flex-col items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50/60 p-8 text-center shadow-2xs">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-emerald-200 bg-white text-emerald-600 shadow-2xs">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <h2 className="mt-4 text-base font-semibold text-emerald-950">
                  {selectedMachine.id} Serviced &amp; Restored to Healthy
                </h2>
                <p className="mt-1.5 max-w-md text-xs leading-relaxed text-emerald-800">
                  Completed SOP for{' '}
                  <strong>
                    {resolvedBannerByMachine[selectedMachine.id].title}
                  </strong>{' '}
                  at {resolvedBannerByMachine[selectedMachine.id].completedAt}.
                  The repair checklist is cleared and work order savings are logged.
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setActiveTab('floor-overview')}
                    className="rounded-lg border border-emerald-300 bg-white px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-50"
                  >
                    Back to Floor Overview
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('spare-parts')}
                    className="rounded-lg border border-emerald-600 bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    View Money Saved (ROI)
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex min-h-[420px] flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-8 text-center shadow-2xs">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-cyan-200 bg-cyan-50 text-cyan-700">
                  <Wrench className="h-6 w-6" />
                </div>
                <h2 className="mt-4 text-base font-semibold text-slate-900">
                  {isPersonalDevice
                    ? 'Ready for Device Health & Care Checklist'
                    : 'Ready for Root-Cause & LOTO SOP Generation'}
                </h2>
                <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500">
                  Click{' '}
                  <strong className="text-cyan-700">
                    Run AI Root-Cause Diagnosis
                  </strong>{' '}
                  above to analyze {selectedMachine.id} readings and build a 5-step{' '}
                  {isPersonalDevice ? 'device care' : 'LOTO repair'} checklist.
                </p>
              </div>
            )
          ) : (
            <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-cyan-700">
                      {currentReport.machineId}
                    </span>
                    <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-700">
                      {currentReport.confidencePercent}% Confidence
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-medium ${ENGINE_BADGE[currentReport.engineSource].className}`}
                    >
                      {ENGINE_BADGE[currentReport.engineSource].label}
                    </span>
                  </div>
                  <h2 className="mt-2 text-lg font-semibold text-slate-900">
                    {currentReport.rootCauseTitle}
                  </h2>
                </div>

                <div className="text-right font-mono text-[11px] text-slate-500">
                  <p>Generated: {currentReport.generatedAt}</p>
                  <p className="font-medium text-cyan-700">
                    Est. Repair: {currentReport.estimatedRepairTimeMins} mins
                  </p>
                  <p className="font-medium text-slate-700">
                    Part: {currentReport.requiredPart}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-lg border border-rose-200 bg-rose-50 p-3.5">
                <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                <div>
                  <p className="font-mono text-xs font-bold uppercase tracking-wider text-rose-800">
                    {selectedMachine.id === 'HOST-PC' ||
                    /android|iphone|ipad|mobile|laptop|browser|system monitor/i.test(
                      `${selectedMachine.name} ${selectedMachine.type} ${selectedMachine.zone}`,
                    )
                      ? 'Device Safety & Care Notice'
                      : 'LOTO Safety Lockout Warning'}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-rose-900">
                    {currentReport.safetyLockoutWarning}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                  <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-cyan-700">
                    Technical Root-Cause Analysis
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
                    {currentReport.technicalAnalysis}
                  </p>
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                  <p className="flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-amber-700">
                    <CalendarClock className="h-3.5 w-3.5" />
                    Shift Rescheduling Advice
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
                    {currentReport.shiftReschedulingAdvice}
                  </p>
                </div>
              </div>

              <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Interactive Technician SOP Checklist
                  </h3>
                  <span className="font-mono text-xs font-medium text-cyan-700">
                    {completedCount} / {totalSteps} steps completed
                  </span>
                </div>

                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all"
                    style={{
                      width: `${totalSteps > 0 ? (completedCount / totalSteps) * 100 : 0}%`,
                    }}
                  />
                </div>

                <div className="space-y-2">
                  {currentReport.repairChecklist.map((step) => {
                    const isChecked = checkedSteps.includes(step.step);
                    return (
                      <button
                        key={step.step}
                        type="button"
                        onClick={() => toggleStep(step.step)}
                        className={`flex w-full items-start gap-3 rounded-lg border p-3 text-left transition-colors ${
                          isChecked
                            ? 'border-emerald-200 bg-emerald-50'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        {isChecked ? (
                          <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                        ) : (
                          <Square className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-semibold text-cyan-700">
                              Step {step.step}
                            </span>
                            <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-500">
                              <Clock className="h-3 w-3" />
                              {step.estimatedMins}m
                            </span>
                            {step.safetyCritical ? (
                              <span className="rounded border border-rose-200 bg-rose-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-rose-700">
                                Safety Critical
                              </span>
                            ) : null}
                          </div>
                          <p
                            className={`mt-1 text-xs leading-relaxed ${
                              isChecked
                                ? 'text-slate-500 line-through'
                                : 'text-slate-700'
                            }`}
                          >
                            {step.action}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={handleDownloadSop}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  <Download className="h-3.5 w-3.5 text-cyan-600" />
                  <span>Download SOP (.txt)</span>
                </button>

                <button
                  type="button"
                  onClick={handleCompleteSopAndResolve}
                  disabled={!allStepsChecked}
                  title={
                    allStepsChecked
                      ? 'Resolve work order and restore machine to healthy baseline'
                      : 'Check off all SOP steps to enable completion'
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600 bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Mark SOP Complete &amp; Resolve Machine</span>
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="flex h-[560px] flex-col rounded-xl border border-slate-200 bg-white shadow-2xs xl:col-span-5">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-cyan-200 bg-cyan-50 text-cyan-700">
                <Bot className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Shift Engineer AI Chat
                </h2>
                <p className="font-mono text-[11px] text-slate-500">
                  Context: {selectedMachine.id} + Live {machines.length}-Machine Fleet
                </p>
              </div>
            </div>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-4">
            {messages.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-700">
                <p className="font-semibold text-slate-900">
                  Hey! I&apos;m your Shift Engineer AI buddy.
                </p>
                <p className="mt-1 text-slate-600">
                  I&apos;m watching all {machines.length} machines live. Ask me anything—whether a machine can finish a batch, which asset has the highest ₹ risk, what OEE/Z-score means, or say hi!
                </p>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.role === 'user' ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`max-w-[92%] rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed ${
                      msg.role === 'user'
                        ? 'border-cyan-600 bg-cyan-600 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-800'
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{msg.content}</p>
                  </div>
                  <div className="mt-1 flex items-center gap-2 font-mono text-[10px] text-slate-400">
                    <span>{msg.timestamp}</span>
                    {msg.engineSource ? (
                      <span className="text-slate-500">
                        • {ENGINE_BADGE[msg.engineSource].label}
                      </span>
                    ) : null}
                  </div>
                </div>
              ))
            )}

            {isChatLoading ? (
              <div className="flex items-center gap-2 text-xs text-cyan-700">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span className="font-mono">Consulting plant context...</span>
              </div>
            ) : null}
            <div ref={messagesEndRef} />
          </div>

          <div className="space-y-2.5 border-t border-slate-200 bg-slate-50 p-3.5">
            <div className="flex flex-wrap gap-1.5">
              {quickPrompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={isChatLoading}
                  onClick={() => void sendChatQuestion(prompt)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-left text-[11px] font-medium text-slate-700 transition-colors hover:border-cyan-300 hover:bg-cyan-50 hover:text-cyan-900 disabled:opacity-50"
                >
                  {prompt}
                </button>
              ))}
            </div>

            <form onSubmit={handleChatSubmit} className="flex gap-2">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder={`Ask about ${selectedMachine.id}, SLAs, parts, or ₹ ROI...`}
                className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={isChatLoading || chatInput.trim().length === 0}
                aria-label="Send message"
                className="inline-flex items-center justify-center rounded-lg border border-cyan-600 bg-cyan-600 px-3.5 py-2 text-white transition-colors hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      </div>
    </section>
  );
}

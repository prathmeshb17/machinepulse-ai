'use client';

import { useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { generateSampleFaultCsv, parseSensorCsv } from '@/lib/engine';
import { formatInr, STATUS_META } from '@/lib/formatters';
import type { CsvAnalysisResult, Machine } from '@/types/industrial';

interface CsvAnalyzerModalProps {
  isOpen: boolean;
  onClose: () => void;
  machines: Machine[];
  defaultMachineId: string;
  onApplyToMachine: (machineId: string, result: CsvAnalysisResult) => void;
}

export function CsvAnalyzerModal({
  isOpen,
  onClose,
  machines,
  defaultMachineId,
  onApplyToMachine,
}: CsvAnalyzerModalProps) {
  const [targetMachineId, setTargetMachineId] = useState<string>(defaultMachineId);
  const [csvText, setCsvText] = useState<string>('');
  const [fileName, setFileName] = useState<string>('');
  const [result, setResult] = useState<CsvAnalysisResult | null>(null);

  if (!isOpen) {
    return null;
  }

  const targetMachine =
    machines.find((m) => m.id === targetMachineId) ?? machines[0];

  const runAnalysis = (rawCsv: string) => {
    if (!targetMachine) return;
    setResult(parseSensorCsv(rawCsv, targetMachine));
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    const text = await file.text();
    setCsvText(text);
    runAnalysis(text);
  };

  const handleLoadSample = () => {
    if (!targetMachine) return;
    const sample = generateSampleFaultCsv(targetMachine);
    setFileName(`${targetMachine.id.toLowerCase()}-sample-fault.csv`);
    setCsvText(sample);
    runAnalysis(sample);
  };

  const handleDownloadSample = () => {
    if (!targetMachine) return;
    const sample = generateSampleFaultCsv(targetMachine);
    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${targetMachine.id.toLowerCase()}-sample-fault.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleApply = () => {
    if (!targetMachine || !result?.ok) return;
    onApplyToMachine(targetMachine.id, result);
    onClose();
  };

  const statusMeta = result?.analysis
    ? STATUS_META[result.analysis.status]
    : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="csv-analyzer-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-sm"
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="h-5 w-5 text-cyan-600" />
            <div>
              <h2
                id="csv-analyzer-title"
                className="text-base font-semibold text-slate-900"
              >
                Sensor CSV Ingestion &amp; Anomaly Analyzer
              </h2>
              <p className="text-xs text-slate-500">
                Supports MachinePulse sensor CSVs or general laptop/hardware CSV logs (comma, semicolon, or tab-separated).
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close CSV Analyzer"
            className="rounded-lg border border-slate-200 bg-slate-50 p-1.5 text-slate-500 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5">
              <label
                htmlFor="csv-target-machine"
                className="text-xs font-medium text-slate-600"
              >
                Baseline Profile:
              </label>
              <select
                id="csv-target-machine"
                value={targetMachine?.id ?? ''}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setTargetMachineId(nextId);
                  const nextMachine = machines.find((m) => m.id === nextId);
                  if (nextMachine && csvText.trim().length > 0) {
                    setResult(parseSensorCsv(csvText, nextMachine));
                  }
                }}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900"
              >
                {machines.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.id} — {m.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleLoadSample}
                className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-200 bg-cyan-50 px-3 py-1.5 text-xs font-medium text-cyan-800 hover:bg-cyan-100"
              >
                <Sparkles className="h-3.5 w-3.5 text-cyan-600" />
                <span>Load Sample Fault CSV</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadSample}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                <Download className="h-3.5 w-3.5 text-slate-500" />
                <span>Download Sample</span>
              </button>

              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100">
                <Upload className="h-3.5 w-3.5 text-emerald-600" />
                <span>Choose .CSV File</span>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>
                {fileName ? `Loaded: ${fileName}` : 'Paste CSV text or load a sample'}
              </span>
              <button
                type="button"
                onClick={() => runAnalysis(csvText)}
                disabled={csvText.trim().length === 0}
                className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40"
              >
                Re-Analyze Text
              </button>
            </div>
            <textarea
              rows={5}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder="timestamp,vibrationRms,temperatureC,currentA,rpm&#10;09:00:00,1.82,48.4,32.3,4195"
              className="w-full rounded-lg border border-slate-300 bg-slate-50 p-3 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:bg-white focus:outline-none"
            />
          </div>

          {result && !result.ok ? (
            <div className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{result.error}</span>
            </div>
          ) : null}

          {result?.ok && result.analysis && result.oee && statusMeta ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <p className="text-[11px] text-slate-500">Verdict</p>
                  <p className={`mt-1 font-mono text-sm font-bold ${statusMeta.textClass}`}>
                    {statusMeta.label.toUpperCase()} ({result.analysis.diagnosticCode})
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <p className="text-[11px] text-slate-500">Peak Z-Score</p>
                  <p className="mt-1 font-mono text-sm font-bold text-cyan-700">
                    {result.peakZScore.toFixed(2)}σ
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <p className="text-[11px] text-slate-500">Health / RUL</p>
                  <p className="mt-1 font-mono text-sm font-bold text-slate-900">
                    {result.analysis.healthScore}% / {result.analysis.rulHours}h
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <p className="text-[11px] text-slate-500">Computed OEE</p>
                  <p className="mt-1 font-mono text-sm font-bold text-slate-900">
                    {result.oee.overall.toFixed(1)}%
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <p className="text-[11px] text-slate-500">Loss Prevented</p>
                  <p className="mt-1 font-mono text-sm font-bold text-emerald-700">
                    {formatInr(result.analysis.estimatedLossPreventedInr)}
                  </p>
                </div>
              </div>

              {result.mappingSummary ? (
                <div className="rounded-lg border border-cyan-200 bg-cyan-50 px-3 py-2 font-mono text-[11px] text-cyan-900">
                  {result.mappingSummary}
                  {result.skippedRows && result.skippedRows > 0
                    ? ` • Skipped ${result.skippedRows} non-numeric/unit row(s)`
                    : ''}
                </div>
              ) : null}

              <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-cyan-600" />
                <span>{result.analysis.explanation}</span>
              </div>

              <div className="max-h-48 overflow-auto rounded-lg border border-slate-200">
                <table className="w-full border-collapse text-left font-mono text-xs">
                  <thead className="sticky top-0 bg-slate-50 text-slate-500">
                    <tr className="border-b border-slate-200">
                      <th className="px-3 py-2">Timestamp</th>
                      <th className="px-3 py-2 text-right">Vib (mm/s)</th>
                      <th className="px-3 py-2 text-right">Temp (°C)</th>
                      <th className="px-3 py-2 text-right">Current (A)</th>
                      <th className="px-3 py-2 text-right">RPM</th>
                      <th className="px-3 py-2 text-right">Z-Score</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {result.points.slice(-200).map((pt, index) => (
                      <tr key={`${pt.timestamp}-${index}`} className="hover:bg-slate-50">
                        <td className="px-3 py-1.5 text-slate-700">{pt.timestamp}</td>
                        <td className="px-3 py-1.5 text-right text-slate-800">
                          {pt.vibrationRms.toFixed(2)}
                        </td>
                        <td className="px-3 py-1.5 text-right text-slate-800">
                          {pt.temperatureC.toFixed(1)}
                        </td>
                        <td className="px-3 py-1.5 text-right text-slate-800">
                          {pt.currentA.toFixed(1)}
                        </td>
                        <td className="px-3 py-1.5 text-right text-slate-800">
                          {Math.round(pt.rpm)}
                        </td>
                        <td
                          className={`px-3 py-1.5 text-right font-semibold ${
                            pt.zScore >= 3.5
                              ? 'text-rose-700'
                              : pt.zScore >= 2.0
                                ? 'text-amber-700'
                                : 'text-emerald-700'
                          }`}
                        >
                          {pt.zScore.toFixed(2)}σ
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-5 py-3">
          <span className="font-mono text-xs text-slate-500">
            {result?.ok ? `${result.rowCount} rows scored` : 'Awaiting CSV input'}
          </span>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              Close
            </button>
            <button
              type="button"
              onClick={handleApply}
              disabled={!result?.ok}
              className="rounded-lg border border-cyan-600 bg-cyan-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Apply Telemetry to {targetMachine?.id ?? 'Machine'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

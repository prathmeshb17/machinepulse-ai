'use client';

import {
  Menu,
  Pause,
  Play,
  RotateCcw,
  Upload,
} from 'lucide-react';
import { useFleet } from '@/context/FleetContext';

export function HeaderBar() {
  const {
    isSimulating,
    simulationSpeed,
    toggleSimulation,
    resetFleet,
    setCsvModalOpen,
    setMobileNavOpen,
    launchJudgeDemo,
  } = useFleet();

  return (
    <header className="border-b border-slate-200 bg-white px-4 py-4 shadow-2xs sm:px-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            aria-label="Open navigation menu"
            className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                MachinePulse AI
              </h1>
              {isSimulating ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                  Live ({simulationSpeed}x)
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                  <span className="h-2 w-2 rounded-full bg-slate-400" />
                  Standby
                </span>
              )}
            </div>
            <p className="mt-0.5 text-sm text-slate-500">
              Smart Factory Health &amp; Breakdown Prevention
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={launchJudgeDemo}
            className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-600 bg-cyan-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-cyan-700"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            <span>Run Guided Demo</span>
          </button>

          <button
            type="button"
            onClick={toggleSimulation}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
              isSimulating
                ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {isSimulating ? (
              <>
                <Pause className="h-3.5 w-3.5" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 text-emerald-600" />
                <span>Start Live</span>
              </>
            )}
          </button>

          <div className="flex items-center gap-1 border-l border-slate-200 pl-2">
            <button
              type="button"
              onClick={() => setCsvModalOpen(true)}
              title="Upload Sensor CSV log"
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
            >
              <Upload className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Upload CSV</span>
            </button>

            <button
              type="button"
              onClick={resetFleet}
              title="Reset factory simulation to baseline"
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Reset</span>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}

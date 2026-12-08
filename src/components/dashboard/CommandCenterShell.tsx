'use client';

import { AiCopilotView } from '@/components/dashboard/AiCopilotView';
import { CsvAnalyzerModal } from '@/components/dashboard/CsvAnalyzerModal';
import { FloorOverview } from '@/components/dashboard/FloorOverview';
import { KpiStrip } from '@/components/dashboard/KpiStrip';
import { LiveTelemetryView } from '@/components/dashboard/LiveTelemetryView';
import { SparePartsRoiView } from '@/components/dashboard/SparePartsRoiView';
import { WorkOrdersView } from '@/components/dashboard/WorkOrdersView';
import { HeaderBar } from '@/components/layout/HeaderBar';
import { JudgeDemoBanner } from '@/components/layout/JudgeDemoBanner';
import { Sidebar } from '@/components/layout/Sidebar';
import { ToastViewport } from '@/components/layout/ToastViewport';
import { FleetProvider, useFleet } from '@/context/FleetContext';

function CommandCenterContent() {
  const {
    activeTab,
    machines,
    selectedMachine,
    isCsvModalOpen,
    setCsvModalOpen,
    applyCsvResult,
    judgeDemoActive,
  } = useFleet();

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      <Sidebar />

      <div className="flex min-w-0 flex-1 flex-col">
        <HeaderBar />

        <main
          className={`flex-1 space-y-6 p-4 sm:p-6 ${
            judgeDemoActive ? 'pb-44 lg:pb-32' : ''
          }`}
        >
          <KpiStrip />

          {activeTab === 'floor-overview' && <FloorOverview />}

          {activeTab === 'live-telemetry' && <LiveTelemetryView />}

          {activeTab === 'work-orders' && <WorkOrdersView />}

          {activeTab === 'spare-parts' && <SparePartsRoiView />}

          {activeTab === 'ai-copilot' && <AiCopilotView />}
        </main>
      </div>

      <CsvAnalyzerModal
        key={selectedMachine.id}
        isOpen={isCsvModalOpen}
        onClose={() => setCsvModalOpen(false)}
        machines={machines}
        defaultMachineId={selectedMachine.id}
        onApplyToMachine={applyCsvResult}
      />

      <ToastViewport />
      <JudgeDemoBanner />
    </div>
  );
}

export function CommandCenterShell() {
  return (
    <FleetProvider>
      <CommandCenterContent />
    </FleetProvider>
  );
}

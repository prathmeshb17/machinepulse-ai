'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  analyzeMachine,
  clearFault,
  evaluateTelemetryPoint,
  generateNextTick,
  injectFault,
  syncWorkOrdersForFleet,
  syncWorkOrdersForMachine,
} from '@/lib/engine';
import { formatInr } from '@/lib/formatters';
import { MOCK_MACHINES, MOCK_SPARE_PARTS } from '@/lib/mockFleet';
import type {
  CsvAnalysisResult,
  FaultType,
  FleetSnapshot,
  Machine,
  PersistenceMode,
  SparePart,
  WorkOrder,
} from '@/types/industrial';

const LOCAL_STORAGE_KEY = 'machinepulse-fleet-v1';

export type NavTabId =
  | 'floor-overview'
  | 'live-telemetry'
  | 'work-orders'
  | 'spare-parts'
  | 'ai-copilot';

export type ToastTone = 'info' | 'warning' | 'critical' | 'success';

export interface ToastMessage {
  id: string;
  title: string;
  description: string;
  tone: ToastTone;
}

interface FleetSimulationState {
  machines: Machine[];
  workOrders: WorkOrder[];
  tickCount: number;
}

function createInitialSimulationState(): FleetSimulationState {
  const hydratedMachines = MOCK_MACHINES.map((machine) => {
    const evaluated = analyzeMachine(machine);
    return {
      ...machine,
      status: evaluated.status,
      healthScore: evaluated.healthScore,
      rulHours: evaluated.rulHours,
      oee: evaluated.oee,
      lastAnalysis: evaluated.analysis,
    };
  });

  const initialOrders = syncWorkOrdersForFleet(hydratedMachines, []);

  return {
    machines: hydratedMachines,
    workOrders: initialOrders,
    tickCount: 0,
  };
}

export interface LaptopHostSnapshot {
  cpuModel: string;
  coreCount: number;
  cpuUsagePct: number;
  memoryUsagePct: number;
  usedMemGb: number;
  totalMemGb: number;
  avgClockMhz: number;
  isCloudHosted: boolean;
}

export interface NewMachineInput {
  id: string;
  name: string;
  type: string;
  zone: string;
  hourlyDowntimeCostInr: number;
  baseline: {
    vibrationRms: number;
    temperatureC: number;
    currentA: number;
    rpm: number;
  };
}

interface FleetContextValue {
  machines: Machine[];
  workOrders: WorkOrder[];
  spareParts: SparePart[];
  verifiedSavingsInr: number;
  partsSpendInr: number;
  activeTab: NavTabId;
  selectedMachineId: string;
  selectedMachine: Machine;
  isSimulating: boolean;
  isScanningLaptop: boolean;
  laptopHostSnapshot: LaptopHostSnapshot | null;
  dbMode: PersistenceMode;
  simulationSpeed: 1 | 2.5;
  tickCount: number;
  isCsvModalOpen: boolean;
  isMobileNavOpen: boolean;
  judgeDemoActive: boolean;
  demoStepVisitedWorkOrders: boolean;
  demoStepDiagnosed: boolean;
  toasts: ToastMessage[];
  setActiveTab: (tab: NavTabId) => void;
  setSelectedMachineId: (machineId: string) => void;
  setMobileNavOpen: (open: boolean) => void;
  toggleSimulation: () => void;
  toggleLaptopScan: () => void;
  resetFleet: () => void;
  setCsvModalOpen: (open: boolean) => void;
  triggerFault: (machineId: string, faultType: FaultType) => void;
  resetMachine: (machineId: string) => void;
  addMachine: (input: NewMachineInput) => { ok: boolean; error?: string };
  removeMachine: (machineId: string) => void;
  applyCsvResult: (machineId: string, result: CsvAnalysisResult) => void;
  dispatchWorkOrder: (workOrderId: string) => void;
  resolveWorkOrder: (workOrderId: string) => void;
  restockSparePart: (partId: string, qty?: number) => void;
  inspectTelemetry: (machineId: string) => void;
  openInCopilot: (machineId: string) => void;
  launchJudgeDemo: () => void;
  exitJudgeDemo: () => void;
  markDemoDiagnosisRun: () => void;
  dismissToast: (toastId: string) => void;
}

const FleetContext = createContext<FleetContextValue | null>(null);

export function FleetProvider({ children }: { children: ReactNode }) {
  const [simState, setSimState] = useState<FleetSimulationState>(
    createInitialSimulationState,
  );
  const [spareParts, setSpareParts] = useState<SparePart[]>(
    () => MOCK_SPARE_PARTS.map((p) => ({ ...p })),
  );
  const [verifiedSavingsInr, setVerifiedSavingsInr] = useState<number>(0);
  const [partsSpendInr, setPartsSpendInr] = useState<number>(0);
  const [activeTab, setActiveTabState] = useState<NavTabId>('floor-overview');
  const [selectedMachineId, setSelectedMachineId] = useState<string>(
    MOCK_MACHINES[0]?.id ?? 'CNC-01',
  );
  const [isSimulating, setIsSimulating] = useState<boolean>(false);
  const [isScanningLaptop, setIsScanningLaptop] = useState<boolean>(false);
  const [laptopHostSnapshot, setLaptopHostSnapshot] =
    useState<LaptopHostSnapshot | null>(null);
  const [dbMode, setDbMode] = useState<PersistenceMode>('browser-local');
  const [simulationSpeed, setSimulationSpeed] = useState<1 | 2.5>(1);
  const [isCsvModalOpen, setCsvModalOpen] = useState<boolean>(false);
  const [isMobileNavOpen, setMobileNavOpen] = useState<boolean>(false);

  const [judgeDemoActive, setJudgeDemoActive] = useState<boolean>(false);
  const [demoStepVisitedWorkOrders, setDemoStepVisitedWorkOrders] =
    useState<boolean>(false);
  const [demoStepDiagnosed, setDemoStepDiagnosed] = useState<boolean>(false);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const nextToastIdRef = useRef<number>(1);
  const prevWorkOrdersRef = useRef<WorkOrder[]>(simState.workOrders);
  const suppressNextOrderToastRef = useRef<boolean>(false);
  const hasHydratedDbRef = useRef<boolean>(false);
  const skipNextDbSaveRef = useRef<boolean>(false);

  const dismissToast = useCallback((toastId: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== toastId));
  }, []);

  const pushToast = useCallback(
    (title: string, description: string, tone: ToastTone) => {
      const id = `toast-${nextToastIdRef.current}`;
      nextToastIdRef.current += 1;

      setToasts((prev) => [...prev.slice(-3), { id, title, description, tone }]);

      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    [],
  );

  // Hydrate fleet state from server database (or browser storage fallback) on mount
  useEffect(() => {
    let active = true;

    const applySnapshot = (snapshot: FleetSnapshot) => {
      if (!snapshot.machines || snapshot.machines.length === 0) return;
      suppressNextOrderToastRef.current = true;
      skipNextDbSaveRef.current = true;
      setSimState({
        machines: snapshot.machines,
        workOrders: snapshot.workOrders,
        tickCount: 0,
      });
      setSpareParts(snapshot.spareParts);
      setVerifiedSavingsInr(snapshot.verifiedSavingsInr);
      setPartsSpendInr(snapshot.partsSpendInr);
      setSelectedMachineId(snapshot.machines[0].id);
    };

    const loadPersistedFleet = async () => {
      try {
        const res = await fetch('/api/fleet', { cache: 'no-store' });
        if (res.ok && active) {
          const data = (await res.json()) as {
            mode: PersistenceMode;
            hasSavedRecord: boolean;
            snapshot: FleetSnapshot;
          };
          setDbMode(data.mode);

          if (data.hasSavedRecord && data.snapshot) {
            applySnapshot(data.snapshot);
            hasHydratedDbRef.current = true;
            return;
          }
        }
      } catch {
        // Fallback to localStorage below
      }

      if (!active) return;

      try {
        const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as FleetSnapshot;
          if (
            Array.isArray(parsed.machines) &&
            parsed.machines.length > 0 &&
            Array.isArray(parsed.workOrders) &&
            Array.isArray(parsed.spareParts)
          ) {
            applySnapshot(parsed);
          }
        }
      } catch {
        // Ignore malformed localStorage cache
      } finally {
        hasHydratedDbRef.current = true;
      }
    };

    void loadPersistedFleet();
    return () => {
      active = false;
    };
  }, []);

  // Auto-persist fleet changes (debounced) to both server DB and localStorage
  useEffect(() => {
    if (!hasHydratedDbRef.current) {
      return undefined;
    }

    if (skipNextDbSaveRef.current) {
      skipNextDbSaveRef.current = false;
      return undefined;
    }

    const timeoutId = window.setTimeout(() => {
      const snapshot: FleetSnapshot = {
        machines: simState.machines,
        workOrders: simState.workOrders,
        spareParts,
        verifiedSavingsInr,
        partsSpendInr,
        updatedAt: new Date().toISOString(),
      };

      try {
        window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(snapshot));
      } catch {
        // Ignore storage quota errors
      }

      void fetch('/api/fleet', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(snapshot),
      }).catch(() => {
        // Non-blocking sync
      });
    }, 350);

    return () => window.clearTimeout(timeoutId);
  }, [
    simState.machines,
    simState.workOrders,
    spareParts,
    verifiedSavingsInr,
    partsSpendInr,
  ]);

  // Detect new or escalated work orders across ticks, fault injections, and CSV uploads
  useEffect(() => {
    if (suppressNextOrderToastRef.current) {
      suppressNextOrderToastRef.current = false;
      prevWorkOrdersRef.current = simState.workOrders;
      return;
    }

    const prevMap = new Map(
      prevWorkOrdersRef.current.map((wo) => [wo.id, wo]),
    );

    for (const order of simState.workOrders) {
      const previous = prevMap.get(order.id);
      if (!previous) {
        pushToast(
          `${order.id} Auto-Generated (${order.severity.toUpperCase()})`,
          `${order.machineId} routed to ${order.assignedTeam} • SLA ${order.slaHours}h`,
          order.severity === 'critical' ? 'critical' : 'warning',
        );
      } else if (
        previous.severity === 'watch' &&
        order.severity === 'critical'
      ) {
        pushToast(
          `${order.id} Escalated to CRITICAL`,
          `${order.machineId} crossed 3.5σ threshold • SLA tightened to 2h`,
          'critical',
        );
      }
    }

    prevWorkOrdersRef.current = simState.workOrders;
  }, [simState.workOrders, pushToast]);

  useEffect(() => {
    if (!isSimulating) {
      return undefined;
    }

    const intervalMs = simulationSpeed === 2.5 ? 400 : 1000;
    const intervalId = window.setInterval(() => {
      setSimState((prev) => {
        const nextMachines = prev.machines.map((m) =>
          isScanningLaptop && (m.id === 'HOST-PC' || m.id === 'CLOUD-SRV')
            ? m
            : generateNextTick(m),
        );
        const nextWorkOrders = syncWorkOrdersForFleet(
          nextMachines,
          prev.workOrders,
        );
        return {
          machines: nextMachines,
          workOrders: nextWorkOrders,
          tickCount: prev.tickCount + 1,
        };
      });
    }, intervalMs);

    return () => window.clearInterval(intervalId);
  }, [isSimulating, simulationSpeed, isScanningLaptop]);

  const isLocalHostSession =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1');

  useEffect(() => {
    if (!isScanningLaptop) {
      return undefined;
    }

    let cancelled = false;

    const applyHostSnapshot = (payload: {
      timestamp: string;
      isCloudHosted: boolean;
      host: Omit<LaptopHostSnapshot, 'isCloudHosted'>;
      telemetry: {
        vibrationRms: number;
        temperatureC: number;
        currentA: number;
        rpm: number;
      };
    }) => {
      setLaptopHostSnapshot({
        ...payload.host,
        isCloudHosted: payload.isCloudHosted,
      });

      setSimState((prev) => {
        const hostId = 'HOST-PC';
        const existing = prev.machines.find((m) => m.id === hostId);
        const baseMachine: Machine = existing ?? {
          id: hostId,
          name: payload.host.cpuModel,
          type: `${payload.host.coreCount}-Core System Monitor`,
          zone: payload.isCloudHosted ? 'Your Browser Device' : 'This Laptop',
          status: 'healthy',
          healthScore: 100,
          oee: {
            availability: 96.5,
            performance: 96.5,
            quality: 99.3,
            overall: 92.5,
          },
          rulHours: 1200,
          hourlyDowntimeCostInr: 8000,
          baseline: {
            vibrationRms: 1.8,
            temperatureC: 50.0,
            currentA: 24.0,
            rpm: Math.max(400, payload.host.avgClockMhz),
          },
          telemetry: [],
        };

        const { scoredPoint, analysis, oee } = evaluateTelemetryPoint(
          {
            timestamp: payload.timestamp,
            ...payload.telemetry,
          },
          baseMachine.telemetry,
          baseMachine,
        );

        const updatedHostMachine: Machine = {
          ...baseMachine,
          telemetry: [...baseMachine.telemetry, scoredPoint].slice(-40),
          status: analysis.status,
          healthScore: analysis.healthScore,
          rulHours: analysis.rulHours,
          oee,
          lastAnalysis: analysis,
        };

        const nextMachines = existing
          ? prev.machines.map((m) =>
              m.id === hostId ? updatedHostMachine : m,
            )
          : [updatedHostMachine, ...prev.machines];

        const nextWorkOrders = syncWorkOrdersForMachine(
          updatedHostMachine,
          prev.workOrders,
        );

        return {
          ...prev,
          machines: nextMachines,
          workOrders: nextWorkOrders,
        };
      });
    };

    const pollBrowserDevice = async () => {
      // Measure real browser main-thread scheduling jitter over ~120ms as a live load proxy
      const start = performance.now();
      await new Promise((resolve) => setTimeout(resolve, 120));
      if (cancelled) return;
      const elapsed = performance.now() - start;
      const jitterMs = Math.max(0, elapsed - 120);

      const nav = navigator as Navigator & {
        deviceMemory?: number;
        userAgentData?: { platform?: string };
      };
      const perfMem = (
        performance as Performance & {
          memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number };
        }
      ).memory;

      const coreCount = nav.hardwareConcurrency || 4;
      const ua = navigator.userAgent || '';
      const rawPlatform = nav.userAgentData?.platform || nav.platform || '';
      const platformLabel = /android/i.test(ua)
        ? 'Android'
        : /iphone|ipad|ipod/i.test(ua)
          ? 'iPhone / iPad'
          : /win/i.test(rawPlatform) || /windows/i.test(ua)
            ? 'Windows'
            : /mac/i.test(rawPlatform) || /macintosh/i.test(ua)
              ? 'macOS'
              : rawPlatform || 'Desktop Browser';
      const memTotalGb = nav.deviceMemory ?? 8;
      const heapPct = perfMem
        ? (perfMem.usedJSHeapSize / perfMem.jsHeapSizeLimit) * 100
        : 22;
      const cpuLoadProxyPct = Math.max(4, Math.min(95, 8 + jitterMs * 2.5));

      const vibrationRms = Number(
        (1.65 + (cpuLoadProxyPct / 100) * 1.1).toFixed(2),
      );
      const temperatureC = Number(
        (45 + (cpuLoadProxyPct / 100) * 28 + (heapPct / 100) * 6).toFixed(1),
      );
      const currentA = Number(
        (21 + (cpuLoadProxyPct / 100) * 14 + (heapPct / 100) * 3).toFixed(1),
      );

      applyHostSnapshot({
        timestamp: new Date().toTimeString().slice(0, 8),
        isCloudHosted: true,
        host: {
          cpuModel: `${platformLabel} (${coreCount}-Core Device)`,
          coreCount,
          cpuUsagePct: Number(cpuLoadProxyPct.toFixed(1)),
          memoryUsagePct: Number(heapPct.toFixed(1)),
          usedMemGb: Number(((memTotalGb * heapPct) / 100).toFixed(1)),
          totalMemGb: memTotalGb,
          avgClockMhz: 2400,
        },
        telemetry: {
          vibrationRms,
          temperatureC,
          currentA,
          rpm: 2400,
        },
      });
    };

    const pollHost = async () => {
      if (!isLocalHostSession) {
        await pollBrowserDevice();
        return;
      }

      try {
        const res = await fetch('/api/host-telemetry', { cache: 'no-store' });
        if (!res.ok || cancelled) return;

        const data = (await res.json()) as {
          timestamp: string;
          isCloudHosted: boolean;
          host: Omit<LaptopHostSnapshot, 'isCloudHosted'>;
          telemetry: {
            vibrationRms: number;
            temperatureC: number;
            currentA: number;
            rpm: number;
          };
        };

        if (cancelled) return;
        applyHostSnapshot(data);
      } catch {
        // Ignore transient fetch interruptions while polling
      }
    };

    void pollHost();
    const id = window.setInterval(() => {
      void pollHost();
    }, 2000);

    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [isScanningLaptop, isLocalHostSession]);

  const setActiveTab = useCallback(
    (tab: NavTabId) => {
      setActiveTabState(tab);
      setMobileNavOpen(false);
      if (tab === 'work-orders') {
        setDemoStepVisitedWorkOrders(true);
      }
    },
    [],
  );

  const toggleSimulation = useCallback(() => {
    setIsSimulating((prev) => {
      if (prev) {
        setSimulationSpeed(1);
      }
      return !prev;
    });
  }, []);

  const toggleLaptopScan = useCallback(() => {
    setIsScanningLaptop((prev) => {
      const next = !prev;
      if (next) {
        setSelectedMachineId('HOST-PC');
        if (isLocalHostSession) {
          pushToast(
            'Live Laptop Scan Started',
            'Reading real-time CPU, RAM & clock telemetry every 2s (read-only)',
            'info',
          );
        } else {
          pushToast(
            'Browser Device Scan Started',
            'Reading browser-visible cores & memory load (cloud sites hide exact CPU brand/°C — use Upload CSV for full logs)',
            'info',
          );
        }
      } else {
        pushToast(
          isLocalHostSession
            ? 'Live Laptop Scan Paused'
            : 'Device Scan Paused',
          'Stopped reading host system metrics',
          'info',
        );
      }
      return next;
    });
  }, [isLocalHostSession, pushToast]);

  const triggerFault = useCallback(
    (machineId: string, faultType: FaultType) => {
      setSimState((prev) => {
        let updatedMachine: Machine | null = null;
        const nextMachines = prev.machines.map((m) => {
          if (m.id !== machineId) return m;
          updatedMachine = injectFault(m, faultType);
          return updatedMachine;
        });

        const nextWorkOrders = updatedMachine
          ? syncWorkOrdersForMachine(updatedMachine, prev.workOrders)
          : prev.workOrders;

        return {
          ...prev,
          machines: nextMachines,
          workOrders: nextWorkOrders,
        };
      });
    },
    [],
  );

  const resetMachine = useCallback((machineId: string) => {
    setSimState((prev) => ({
      ...prev,
      machines: prev.machines.map((m) =>
        m.id === machineId ? clearFault(m) : m,
      ),
    }));
  }, []);

  const addMachine = useCallback(
    (input: NewMachineInput): { ok: boolean; error?: string } => {
      const normalizedId = input.id.trim().toUpperCase();
      const name = input.name.trim();
      const type = input.type.trim() || 'Industrial Equipment';
      const zone = input.zone.trim() || 'Zone A';

      if (!normalizedId) {
        return { ok: false, error: 'Machine ID is required.' };
      }
      if (!name) {
        return { ok: false, error: 'Machine Name is required.' };
      }
      if (simState.machines.some((m) => m.id.toUpperCase() === normalizedId)) {
        return {
          ok: false,
          error: `Machine ID "${normalizedId}" already exists on the floor.`,
        };
      }

      const draftMachine: Machine = {
        id: normalizedId,
        name,
        type,
        zone,
        status: 'healthy',
        healthScore: 100,
        oee: {
          availability: 96.5,
          performance: 96.5,
          quality: 99.3,
          overall: 92.5,
        },
        rulHours: 1200,
        hourlyDowntimeCostInr: Math.max(500, Math.round(input.hourlyDowntimeCostInr)),
        baseline: {
          vibrationRms: Number(input.baseline.vibrationRms.toFixed(2)),
          temperatureC: Number(input.baseline.temperatureC.toFixed(1)),
          currentA: Number(input.baseline.currentA.toFixed(1)),
          rpm: Math.round(input.baseline.rpm),
        },
        telemetry: [
          {
            timestamp: 'Baseline',
            vibrationRms: Number(input.baseline.vibrationRms.toFixed(2)),
            temperatureC: Number(input.baseline.temperatureC.toFixed(1)),
            currentA: Number(input.baseline.currentA.toFixed(1)),
            rpm: Math.round(input.baseline.rpm),
            zScore: 0,
          },
        ],
      };

      const evaluated = analyzeMachine(draftMachine);
      const hydratedMachine: Machine = {
        ...draftMachine,
        status: evaluated.status,
        healthScore: evaluated.healthScore,
        rulHours: evaluated.rulHours,
        oee: evaluated.oee,
        lastAnalysis: evaluated.analysis,
      };

      setSimState((prev) => ({
        ...prev,
        machines: [...prev.machines, hydratedMachine],
      }));
      setSelectedMachineId(hydratedMachine.id);

      pushToast(
        `Added ${hydratedMachine.id}`,
        `${hydratedMachine.name} (${hydratedMachine.zone}) is now live on the floor`,
        'success',
      );

      return { ok: true };
    },
    [simState.machines, pushToast],
  );

  const removeMachine = useCallback(
    (machineId: string) => {
      if (simState.machines.length <= 1) {
        pushToast(
          'Cannot Remove Last Machine',
          'At least one machine must remain on the shop floor.',
          'warning',
        );
        return;
      }

      const target = simState.machines.find((m) => m.id === machineId);
      if (!target) return;

      if (machineId === 'HOST-PC' || machineId === 'CLOUD-SRV') {
        setIsScanningLaptop(false);
        setLaptopHostSnapshot(null);
      }

      const nextMachines = simState.machines.filter((m) => m.id !== machineId);
      if (selectedMachineId === machineId && nextMachines[0]) {
        setSelectedMachineId(nextMachines[0].id);
      }

      setSimState((prev) => ({
        ...prev,
        machines: prev.machines.filter((m) => m.id !== machineId),
        workOrders: prev.workOrders.filter(
          (wo) => !(wo.machineId === machineId && wo.status !== 'resolved'),
        ),
      }));

      pushToast(
        `Removed ${target.id}`,
        `${target.name} removed from the floor`,
        'info',
      );
    },
    [simState.machines, selectedMachineId, pushToast],
  );

  const applyCsvResult = useCallback(
    (machineId: string, result: CsvAnalysisResult) => {
      if (!result.ok || !result.analysis || !result.oee) return;

      setSimState((prev) => {
        let updatedMachine: Machine | null = null;
        const nextMachines = prev.machines.map((m) => {
          if (m.id !== machineId) return m;
          updatedMachine = {
            ...m,
            telemetry: result.points.slice(-40),
            status: result.analysis!.status,
            healthScore: result.analysis!.healthScore,
            rulHours: result.analysis!.rulHours,
            oee: result.oee!,
            activeFault: undefined,
            lastAnalysis: result.analysis,
          };
          return updatedMachine;
        });

        const nextWorkOrders = updatedMachine
          ? syncWorkOrdersForMachine(updatedMachine, prev.workOrders)
          : prev.workOrders;

        return {
          ...prev,
          machines: nextMachines,
          workOrders: nextWorkOrders,
        };
      });
      setSelectedMachineId(machineId);
      pushToast(
        `CSV Telemetry Applied to ${machineId}`,
        `${result.rowCount} rows scored • Peak z=${result.peakZScore.toFixed(2)}σ`,
        result.analysis.status === 'critical' ? 'critical' : 'info',
      );
    },
    [pushToast],
  );

  const dispatchWorkOrder = useCallback(
    (workOrderId: string) => {
      const targetOrder = simState.workOrders.find(
        (order) => order.id === workOrderId && order.status === 'open',
      );
      if (!targetOrder) return;

      const matchingPart = spareParts.find(
        (part) => part.name === targetOrder.requiredPart,
      );

      let reservedText = 'No storeroom stock deducted';
      if (matchingPart && matchingPart.stockQty > 0) {
        setSpareParts((prevParts) =>
          prevParts.map((part) =>
            part.id === matchingPart.id
              ? { ...part, stockQty: Math.max(0, part.stockQty - 1) }
              : part,
          ),
        );
        setPartsSpendInr((prevSpend) => prevSpend + matchingPart.unitCostInr);
        reservedText = `Reserved 1× ${matchingPart.name} (${formatInr(matchingPart.unitCostInr)})`;
      }

      setSimState((prev) => ({
        ...prev,
        workOrders: prev.workOrders.map((order) =>
          order.id === workOrderId
            ? { ...order, status: 'in_progress' }
            : order,
        ),
      }));

      pushToast(
        `${targetOrder.id} Dispatched (${targetOrder.machineId})`,
        reservedText,
        'info',
      );
    },
    [simState.workOrders, spareParts, pushToast],
  );

  const resolveWorkOrder = useCallback(
    (workOrderId: string) => {
      const targetOrder = simState.workOrders.find(
        (order) => order.id === workOrderId && order.status !== 'resolved',
      );
      if (!targetOrder) return;

      setVerifiedSavingsInr(
        (prev) => prev + targetOrder.estimatedLossPreventedInr,
      );

      setSimState((prev) => ({
        ...prev,
        workOrders: prev.workOrders.map((order) =>
          order.id === workOrderId ? { ...order, status: 'resolved' } : order,
        ),
        machines: prev.machines.map((m) =>
          m.id === targetOrder.machineId ? clearFault(m) : m,
        ),
      }));

      pushToast(
        `${targetOrder.machineId} Serviced & Restored`,
        `${targetOrder.id} resolved • ${formatInr(targetOrder.estimatedLossPreventedInr)} downtime prevented`,
        'success',
      );
    },
    [simState.workOrders, pushToast],
  );

  const restockSparePart = useCallback(
    (partId: string, qty = 5) => {
      const targetPart = spareParts.find((p) => p.id === partId);
      setSpareParts((prev) =>
        prev.map((part) =>
          part.id === partId ? { ...part, stockQty: part.stockQty + qty } : part,
        ),
      );
      if (targetPart) {
        pushToast(
          `Restocked ${targetPart.sku}`,
          `+${qty} units added to ${targetPart.name}`,
          'success',
        );
      }
    },
    [spareParts, pushToast],
  );

  const resetFleet = useCallback(() => {
    suppressNextOrderToastRef.current = true;
    skipNextDbSaveRef.current = true;
    setIsSimulating(false);
    setIsScanningLaptop(false);
    setLaptopHostSnapshot(null);
    setSimulationSpeed(1);
    setJudgeDemoActive(false);
    setDemoStepVisitedWorkOrders(false);
    setDemoStepDiagnosed(false);
    setSimState(createInitialSimulationState());
    setSpareParts(MOCK_SPARE_PARTS.map((p) => ({ ...p })));
    setVerifiedSavingsInr(0);
    setPartsSpendInr(0);
    setSelectedMachineId(MOCK_MACHINES[0]?.id ?? 'CNC-01');

    try {
      window.localStorage.removeItem(LOCAL_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    void fetch('/api/fleet', { method: 'DELETE' }).catch(() => {
      // Non-blocking reset
    });
  }, []);

  const launchJudgeDemo = useCallback(() => {
    const baseState = createInitialSimulationState();
    let faultedCnc: Machine | null = null;
    const demoMachines = baseState.machines.map((m) => {
      if (m.id !== 'CNC-01') return m;
      faultedCnc = injectFault(m, 'bearing_wear', 1.25);
      return faultedCnc;
    });
    const demoOrders = faultedCnc
      ? syncWorkOrdersForMachine(faultedCnc, baseState.workOrders)
      : baseState.workOrders;

    suppressNextOrderToastRef.current = true;
    setSimState({
      machines: demoMachines,
      workOrders: demoOrders,
      tickCount: 0,
    });
    setSpareParts(MOCK_SPARE_PARTS.map((p) => ({ ...p })));
    setVerifiedSavingsInr(0);
    setPartsSpendInr(0);
    setSelectedMachineId('CNC-01');
    setActiveTabState('live-telemetry');
    setMobileNavOpen(false);
    setSimulationSpeed(2.5);
    setIsSimulating(true);
    setJudgeDemoActive(true);
    setDemoStepVisitedWorkOrders(false);
    setDemoStepDiagnosed(false);

    pushToast(
      'Judge Demo Active (2.5x Speed)',
      'Bearing Wear injected on CNC-01 — watch Z-Score cross 2.0σ → 3.5σ',
      'info',
    );
  }, [pushToast]);

  const exitJudgeDemo = useCallback(() => {
    setJudgeDemoActive(false);
    setSimulationSpeed(1);
  }, []);

  const markDemoDiagnosisRun = useCallback(() => {
    setDemoStepDiagnosed(true);
  }, []);

  const inspectTelemetry = useCallback(
    (machineId: string) => {
      setSelectedMachineId(machineId);
      setActiveTab('live-telemetry');
    },
    [setActiveTab],
  );

  const openInCopilot = useCallback(
    (machineId: string) => {
      setSelectedMachineId(machineId);
      setActiveTab('ai-copilot');
    },
    [setActiveTab],
  );

  const selectedMachine =
    simState.machines.find((m) => m.id === selectedMachineId) ??
    simState.machines[0];

  return (
    <FleetContext.Provider
      value={{
        machines: simState.machines,
        workOrders: simState.workOrders,
        spareParts,
        verifiedSavingsInr,
        partsSpendInr,
        activeTab,
        selectedMachineId: selectedMachine.id,
        selectedMachine,
        isSimulating,
        isScanningLaptop,
        laptopHostSnapshot,
        dbMode,
        simulationSpeed,
        tickCount: simState.tickCount,
        isCsvModalOpen,
        isMobileNavOpen,
        judgeDemoActive,
        demoStepVisitedWorkOrders,
        demoStepDiagnosed,
        toasts,
        setActiveTab,
        setSelectedMachineId,
        setMobileNavOpen,
        toggleSimulation,
        toggleLaptopScan,
        resetFleet,
        setCsvModalOpen,
        triggerFault,
        resetMachine,
        addMachine,
        removeMachine,
        applyCsvResult,
        dispatchWorkOrder,
        resolveWorkOrder,
        restockSparePart,
        inspectTelemetry,
        openInCopilot,
        launchJudgeDemo,
        exitJudgeDemo,
        markDemoDiagnosisRun,
        dismissToast,
      }}
    >
      {children}
    </FleetContext.Provider>
  );
}

export function useFleet(): FleetContextValue {
  const ctx = useContext(FleetContext);
  if (!ctx) {
    throw new Error('useFleet must be used inside a FleetProvider');
  }
  return ctx;
}

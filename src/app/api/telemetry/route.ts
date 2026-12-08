import { NextResponse } from 'next/server';
import {
  createDefaultFleetSnapshot,
  loadFleetSnapshot,
  saveFleetSnapshot,
} from '@/lib/db/fleetStore';
import {
  evaluateTelemetryPoint,
  syncWorkOrdersForMachine,
} from '@/lib/engine';

interface TelemetryIngestBody {
  machineId: string;
  vibrationRms: number;
  temperatureC: number;
  currentA: number;
  rpm: number;
  timestamp?: string;
}

export async function POST(request: Request) {
  let body: Partial<TelemetryIngestBody>;
  try {
    body = (await request.json()) as Partial<TelemetryIngestBody>;
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON request body.' },
      { status: 400 },
    );
  }

  const machineId =
    typeof body.machineId === 'string' ? body.machineId.trim().toUpperCase() : '';
  const vibrationRms = Number(body.vibrationRms);
  const temperatureC = Number(body.temperatureC);
  const currentA = Number(body.currentA);
  const rpm = Number(body.rpm);

  if (
    !machineId ||
    !Number.isFinite(vibrationRms) ||
    !Number.isFinite(temperatureC) ||
    !Number.isFinite(currentA) ||
    !Number.isFinite(rpm)
  ) {
    return NextResponse.json(
      {
        error:
          'Required numeric fields: machineId, vibrationRms, temperatureC, currentA, rpm.',
      },
      { status: 400 },
    );
  }

  const loaded = await loadFleetSnapshot();
  const snapshot = loaded.snapshot ?? createDefaultFleetSnapshot();
  const target = snapshot.machines.find(
    (m) => m.id.toUpperCase() === machineId,
  );

  if (!target) {
    return NextResponse.json(
      { error: `Machine "${machineId}" not found in fleet.` },
      { status: 404 },
    );
  }

  const timestamp =
    typeof body.timestamp === 'string' && body.timestamp.trim().length > 0
      ? body.timestamp.trim()
      : new Date().toTimeString().slice(0, 8);

  const { scoredPoint, analysis, oee } = evaluateTelemetryPoint(
    { timestamp, vibrationRms, temperatureC, currentA, rpm },
    target.telemetry,
    target,
  );

  const updatedMachine = {
    ...target,
    telemetry: [...target.telemetry, scoredPoint].slice(-40),
    status: analysis.status,
    healthScore: analysis.healthScore,
    rulHours: analysis.rulHours,
    oee,
    lastAnalysis: analysis,
  };

  const nextMachines = snapshot.machines.map((m) =>
    m.id === target.id ? updatedMachine : m,
  );
  const nextWorkOrders = syncWorkOrdersForMachine(
    updatedMachine,
    snapshot.workOrders,
  );

  const saveResult = await saveFleetSnapshot({
    ...snapshot,
    machines: nextMachines,
    workOrders: nextWorkOrders,
  });

  return NextResponse.json({
    ok: true,
    mode: saveResult.mode,
    persisted: saveResult.persisted,
    machineId: updatedMachine.id,
    point: scoredPoint,
    analysis,
    oee,
  });
}

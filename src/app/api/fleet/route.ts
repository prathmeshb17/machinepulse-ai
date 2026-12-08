import { NextResponse } from 'next/server';
import {
  clearFleetSnapshot,
  createDefaultFleetSnapshot,
  loadFleetSnapshot,
  saveFleetSnapshot,
} from '@/lib/db/fleetStore';
import type { FleetSnapshot } from '@/types/industrial';

export async function GET() {
  const { mode, snapshot } = await loadFleetSnapshot();
  return NextResponse.json({
    mode,
    hasSavedRecord: snapshot !== null,
    snapshot: snapshot ?? createDefaultFleetSnapshot(),
  });
}

export async function PUT(request: Request) {
  let body: Partial<FleetSnapshot>;
  try {
    body = (await request.json()) as Partial<FleetSnapshot>;
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON snapshot payload.' },
      { status: 400 },
    );
  }

  if (
    !Array.isArray(body.machines) ||
    body.machines.length === 0 ||
    !Array.isArray(body.workOrders) ||
    !Array.isArray(body.spareParts) ||
    typeof body.verifiedSavingsInr !== 'number' ||
    typeof body.partsSpendInr !== 'number'
  ) {
    return NextResponse.json(
      { error: 'Malformed FleetSnapshot fields.' },
      { status: 400 },
    );
  }

  const result = await saveFleetSnapshot({
    machines: body.machines,
    workOrders: body.workOrders,
    spareParts: body.spareParts,
    verifiedSavingsInr: body.verifiedSavingsInr,
    partsSpendInr: body.partsSpendInr,
    updatedAt: new Date().toISOString(),
  });

  return NextResponse.json({ ok: true, ...result });
}

export async function DELETE() {
  const result = await clearFleetSnapshot();
  return NextResponse.json({
    ok: true,
    ...result,
    snapshot: createDefaultFleetSnapshot(),
  });
}

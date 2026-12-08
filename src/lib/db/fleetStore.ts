import { promises as fs } from 'node:fs';
import path from 'node:path';
import {
  analyzeMachine,
  syncWorkOrdersForFleet,
} from '@/lib/engine';
import { MOCK_MACHINES, MOCK_SPARE_PARTS } from '@/lib/mockFleet';
import type { FleetSnapshot, PersistenceMode } from '@/types/industrial';

const LOCAL_DB_DIR = path.join(process.cwd(), '.data');
const LOCAL_DB_PATH = path.join(LOCAL_DB_DIR, 'machinepulse-db.json');
const CLOUD_ROW_ID = 'plant-in-01';
const UPSTASH_KEY = 'machinepulse:fleet:plant-in-01';

export function getDatabaseMode(): PersistenceMode {
  if (
    process.env.SUPABASE_URL?.trim() &&
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  ) {
    return 'supabase';
  }

  if (
    process.env.UPSTASH_REDIS_REST_URL?.trim() &&
    process.env.UPSTASH_REDIS_REST_TOKEN?.trim()
  ) {
    return 'upstash';
  }

  if (!process.env.VERCEL) {
    return 'local-file';
  }

  return 'browser-local';
}

export function createDefaultFleetSnapshot(): FleetSnapshot {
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
    spareParts: MOCK_SPARE_PARTS.map((p) => ({ ...p })),
    verifiedSavingsInr: 0,
    partsSpendInr: 0,
    updatedAt: new Date().toISOString(),
  };
}

function isValidSnapshot(value: unknown): value is FleetSnapshot {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<FleetSnapshot>;
  return (
    Array.isArray(candidate.machines) &&
    candidate.machines.length > 0 &&
    Array.isArray(candidate.workOrders) &&
    Array.isArray(candidate.spareParts) &&
    typeof candidate.verifiedSavingsInr === 'number' &&
    typeof candidate.partsSpendInr === 'number'
  );
}

async function loadFromSupabase(): Promise<FleetSnapshot | null> {
  const url = process.env.SUPABASE_URL?.trim().replace(/\/$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return null;

  try {
    const res = await fetch(
      `${url}/rest/v1/machinepulse_state?id=eq.${CLOUD_ROW_ID}&select=payload`,
      {
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
        },
        cache: 'no-store',
      },
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as Array<{ payload?: unknown }>;
    const payload = rows[0]?.payload;
    return isValidSnapshot(payload) ? payload : null;
  } catch {
    return null;
  }
}

async function saveToSupabase(snapshot: FleetSnapshot): Promise<boolean> {
  const url = process.env.SUPABASE_URL?.trim().replace(/\/$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return false;

  try {
    const res = await fetch(`${url}/rest/v1/machinepulse_state`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: key,
        Authorization: `Bearer ${key}`,
        Prefer: 'resolution=merge-duplicates',
      },
      body: JSON.stringify({
        id: CLOUD_ROW_ID,
        payload: snapshot,
        updated_at: snapshot.updatedAt,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function deleteFromSupabase(): Promise<boolean> {
  const url = process.env.SUPABASE_URL?.trim().replace(/\/$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return false;

  try {
    const res = await fetch(
      `${url}/rest/v1/machinepulse_state?id=eq.${CLOUD_ROW_ID}`,
      {
        method: 'DELETE',
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
        },
      },
    );
    return res.ok;
  } catch {
    return false;
  }
}

async function loadFromUpstash(): Promise<FleetSnapshot | null> {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim().replace(/\/$/, '');
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return null;

  try {
    const res = await fetch(`${url}/get/${encodeURIComponent(UPSTASH_KEY)}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { result?: string | null };
    if (!data.result) return null;
    const parsed = JSON.parse(data.result) as unknown;
    return isValidSnapshot(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

async function saveToUpstash(snapshot: FleetSnapshot): Promise<boolean> {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim().replace(/\/$/, '');
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return false;

  try {
    const res = await fetch(`${url}/set/${encodeURIComponent(UPSTASH_KEY)}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(snapshot),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function deleteFromUpstash(): Promise<boolean> {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim().replace(/\/$/, '');
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return false;

  try {
    const res = await fetch(`${url}/del/${encodeURIComponent(UPSTASH_KEY)}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function loadFromLocalFile(): Promise<FleetSnapshot | null> {
  try {
    const raw = await fs.readFile(LOCAL_DB_PATH, 'utf8');
    const parsed = JSON.parse(raw) as unknown;
    return isValidSnapshot(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

async function saveToLocalFile(snapshot: FleetSnapshot): Promise<boolean> {
  try {
    await fs.mkdir(LOCAL_DB_DIR, { recursive: true });
    await fs.writeFile(LOCAL_DB_PATH, JSON.stringify(snapshot, null, 2), 'utf8');
    return true;
  } catch {
    return false;
  }
}

async function deleteLocalFile(): Promise<boolean> {
  try {
    await fs.unlink(LOCAL_DB_PATH);
    return true;
  } catch {
    return true;
  }
}

export async function loadFleetSnapshot(): Promise<{
  mode: PersistenceMode;
  snapshot: FleetSnapshot | null;
}> {
  const mode = getDatabaseMode();

  if (mode === 'supabase') {
    return { mode, snapshot: await loadFromSupabase() };
  }
  if (mode === 'upstash') {
    return { mode, snapshot: await loadFromUpstash() };
  }
  if (mode === 'local-file') {
    return { mode, snapshot: await loadFromLocalFile() };
  }
  return { mode, snapshot: null };
}

export async function saveFleetSnapshot(snapshot: FleetSnapshot): Promise<{
  mode: PersistenceMode;
  persisted: boolean;
}> {
  const mode = getDatabaseMode();
  const stamped: FleetSnapshot = {
    ...snapshot,
    updatedAt: new Date().toISOString(),
  };

  if (mode === 'supabase') {
    return { mode, persisted: await saveToSupabase(stamped) };
  }
  if (mode === 'upstash') {
    return { mode, persisted: await saveToUpstash(stamped) };
  }
  if (mode === 'local-file') {
    return { mode, persisted: await saveToLocalFile(stamped) };
  }
  return { mode, persisted: false };
}

export async function clearFleetSnapshot(): Promise<{
  mode: PersistenceMode;
  cleared: boolean;
}> {
  const mode = getDatabaseMode();

  if (mode === 'supabase') {
    return { mode, cleared: await deleteFromSupabase() };
  }
  if (mode === 'upstash') {
    return { mode, cleared: await deleteFromUpstash() };
  }
  if (mode === 'local-file') {
    return { mode, cleared: await deleteLocalFile() };
  }
  return { mode, cleared: true };
}

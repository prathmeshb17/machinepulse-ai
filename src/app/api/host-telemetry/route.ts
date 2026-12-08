import os from 'node:os';
import { NextResponse } from 'next/server';

interface CpuTotals {
  idle: number;
  total: number;
}

let previousCpuTotals: CpuTotals | null = null;

function readCpuTotals(): CpuTotals {
  const cpus = os.cpus();
  let idle = 0;
  let total = 0;

  for (const cpu of cpus) {
    idle += cpu.times.idle;
    total +=
      cpu.times.user +
      cpu.times.nice +
      cpu.times.sys +
      cpu.times.irq +
      cpu.times.idle;
  }

  return { idle, total };
}

async function sampleCpuUsagePct(): Promise<number> {
  if (!previousCpuTotals) {
    const start = readCpuTotals();
    await new Promise((resolve) => setTimeout(resolve, 120));
    const end = readCpuTotals();
    previousCpuTotals = end;

    const totalDiff = end.total - start.total;
    const idleDiff = end.idle - start.idle;
    if (totalDiff <= 0) return 15;
    return Math.max(0, Math.min(100, ((totalDiff - idleDiff) / totalDiff) * 100));
  }

  const current = readCpuTotals();
  const totalDiff = current.total - previousCpuTotals.total;
  const idleDiff = current.idle - previousCpuTotals.idle;
  previousCpuTotals = current;

  if (totalDiff <= 0) return 15;
  return Math.max(0, Math.min(100, ((totalDiff - idleDiff) / totalDiff) * 100));
}

function resolveClockMhz(
  cpus: os.CpuInfo[],
  cpuModel: string,
): number {
  const reported =
    cpus.length > 0
      ? Math.round(
          cpus.reduce((sum, cpu) => sum + (cpu.speed || 0), 0) / cpus.length,
        )
      : 0;
  if (reported > 0) return reported;

  const ghzMatch = /@\s*([\d.]+)\s*GHz/i.exec(cpuModel);
  if (ghzMatch) {
    const ghz = Number(ghzMatch[1]);
    if (Number.isFinite(ghz) && ghz > 0) {
      return Math.round(ghz * 1000);
    }
  }
  return 2400;
}

export async function GET() {
  const cpus = os.cpus();
  const cpuUsagePct = await sampleCpuUsagePct();
  const totalMemBytes = os.totalmem();
  const freeMemBytes = os.freemem();
  const usedMemBytes = totalMemBytes - freeMemBytes;
  const memoryUsagePct =
    totalMemBytes > 0 ? (usedMemBytes / totalMemBytes) * 100 : 0;

  const cpuModel = (cpus[0]?.model ?? 'Local Host Processor').trim();
  const avgClockMhz = resolveClockMhz(cpus, cpuModel);
  const coreCount = cpus.length;
  const totalMemGb = Number((totalMemBytes / 1_073_741_824).toFixed(1));
  const usedMemGb = Number((usedMemBytes / 1_073_741_824).toFixed(1));

  // Calibrated so normal idle/moderate laptop usage (0-45% CPU) stays Healthy (~50C, ~1.8 mm/s, ~24A)
  const vibrationRms = Number((1.65 + (cpuUsagePct / 100) * 1.1).toFixed(2));
  const temperatureC = Number(
    (45 + (cpuUsagePct / 100) * 28 + (memoryUsagePct / 100) * 6).toFixed(1),
  );
  const currentA = Number(
    (21 + (cpuUsagePct / 100) * 14 + (memoryUsagePct / 100) * 3).toFixed(1),
  );
  const rpm = Math.max(400, avgClockMhz);

  return NextResponse.json({
    timestamp: new Date().toTimeString().slice(0, 8),
    isCloudHosted: Boolean(process.env.VERCEL),
    host: {
      cpuModel,
      coreCount,
      platform: os.platform(),
      cpuUsagePct: Number(cpuUsagePct.toFixed(1)),
      memoryUsagePct: Number(memoryUsagePct.toFixed(1)),
      usedMemGb,
      totalMemGb,
      avgClockMhz,
    },
    telemetry: {
      vibrationRms,
      temperatureC,
      currentA,
      rpm,
    },
  });
}

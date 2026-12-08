import {
  analyzeMachine,
  evaluateTelemetryPoint,
} from '@/lib/engine/anomalyEngine';
import type {
  CsvAnalysisResult,
  Machine,
  TelemetryPoint,
} from '@/types/industrial';

type SensorField = 'vibrationRms' | 'temperatureC' | 'currentA' | 'rpm';

interface ColumnMapping {
  timestampIdx: number | null;
  fieldIdx: Record<SensorField, number | null>;
  isTempFahrenheit: boolean;
  isLoadPercentForCurrent: boolean;
  summary: string;
}

function detectDelimiter(headerLine: string): string {
  const candidates = [',', ';', '\t'] as const;
  let best = ',';
  let bestCount = 0;

  for (const delim of candidates) {
    const count = headerLine.split(delim).length - 1;
    if (count > bestCount) {
      bestCount = count;
      best = delim;
    }
  }

  return best;
}

function parseDelimitedLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function normalizeHeader(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\[.*?\]|\(.*?\)/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function parseNumericCell(raw: string | undefined): number | null {
  if (!raw) return null;
  const cleaned = raw
    .trim()
    .replace(/%$|°[cf]$|a$|w$|rpm$|mm\/s$/i, '')
    .replace(/,/g, '')
    .trim();
  if (cleaned.length === 0) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function findBestColumnIndex(
  headers: string[],
  rawHeaders: string[],
  patterns: RegExp[],
  usedIndices: Set<number>,
): number | null {
  for (const pattern of patterns) {
    for (let i = 0; i < headers.length; i += 1) {
      if (usedIndices.has(i)) continue;
      if (pattern.test(headers[i]) || pattern.test(rawHeaders[i].toLowerCase())) {
        return i;
      }
    }
  }
  return null;
}

function detectColumnMapping(
  rawHeaders: string[],
  sampleDataRows: string[][],
): ColumnMapping {
  const normalized = rawHeaders.map(normalizeHeader);
  const used = new Set<number>();

  const timestampIdx = findBestColumnIndex(
    normalized,
    rawHeaders,
    [
      /^(timestamp|time|datetime|date time|date|ts|sampletime|logged at)$/,
      /\b(timestamp|datetime|time|date)\b/,
    ],
    used,
  );
  if (timestampIdx !== null) used.add(timestampIdx);

  const vibIdx = findBestColumnIndex(
    normalized,
    rawHeaders,
    [
      /^vibrationrms$/,
      /\b(vibration|vib|accel|accelerometer|rms|shake|g force)\b/,
    ],
    used,
  );
  if (vibIdx !== null) used.add(vibIdx);

  const tempIdx = findBestColumnIndex(
    normalized,
    rawHeaders,
    [
      /^temperaturec$/,
      /\b(temperature|temp|cputemp|coretemp|package|thermal|celsius|fahrenheit|heat)\b/,
    ],
    used,
  );
  if (tempIdx !== null) used.add(tempIdx);

  const currentIdx = findBestColumnIndex(
    normalized,
    rawHeaders,
    [
      /^currenta$/,
      /\b(current|amps|amperage|amp)\b/,
      /\b(power|watt|watts|battery|cpu|processor|utilization|usage|load)\b/,
    ],
    used,
  );
  if (currentIdx !== null) used.add(currentIdx);

  const rpmIdx = findBestColumnIndex(
    normalized,
    rawHeaders,
    [
      /^rpm$/,
      /\b(rpm|fan|spindle|shaft|speed|clock|freq|frequency|hz)\b/,
    ],
    used,
  );
  if (rpmIdx !== null) used.add(rpmIdx);

  const fieldIdx: Record<SensorField, number | null> = {
    vibrationRms: vibIdx,
    temperatureC: tempIdx,
    currentA: currentIdx,
    rpm: rpmIdx,
  };

  // Generic numeric fallback if zero known sensor headers matched (e.g. arbitrary CSV log)
  const matchedAnySensor = Object.values(fieldIdx).some((v) => v !== null);
  if (!matchedAnySensor) {
    const numericCols: number[] = [];
    for (let col = 0; col < rawHeaders.length; col += 1) {
      if (used.has(col)) continue;
      const hasNumeric = sampleDataRows.some(
        (row) => parseNumericCell(row[col]) !== null,
      );
      if (hasNumeric) numericCols.push(col);
    }

    const fallbackOrder: SensorField[] = [
      'temperatureC',
      'vibrationRms',
      'currentA',
      'rpm',
    ];
    numericCols.slice(0, 4).forEach((colIdx, idx) => {
      fieldIdx[fallbackOrder[idx]] = colIdx;
    });
  }

  const isTempFahrenheit =
    fieldIdx.temperatureC !== null &&
    /(tempf|°f|\bf\b|fahrenheit)/i.test(rawHeaders[fieldIdx.temperatureC]);

  const isLoadPercentForCurrent =
    fieldIdx.currentA !== null &&
    /(%|percent|usage|utilization|load|watt|power)/i.test(
      rawHeaders[fieldIdx.currentA],
    );

  const mappedParts: string[] = [];
  const defaultedParts: string[] = [];

  const labels: Array<[SensorField, string]> = [
    ['vibrationRms', 'Vibration'],
    ['temperatureC', 'Temp'],
    ['currentA', 'Current/Load'],
    ['rpm', 'RPM/Speed'],
  ];

  for (const [field, label] of labels) {
    const idx = fieldIdx[field];
    if (idx !== null) {
      mappedParts.push(`${label} ← "${rawHeaders[idx]}"`);
    } else {
      defaultedParts.push(label);
    }
  }

  const summary =
    defaultedParts.length === 0
      ? `Mapped: ${mappedParts.join(', ')}`
      : `Mapped: ${mappedParts.join(', ')} • Baseline-filled: ${defaultedParts.join(', ')}`;

  return {
    timestampIdx,
    fieldIdx,
    isTempFahrenheit,
    isLoadPercentForCurrent,
    summary,
  };
}

export function parseSensorCsv(
  csvText: string,
  machine: Machine,
): CsvAnalysisResult {
  const rawLines = csvText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'));

  if (rawLines.length < 2) {
    return {
      ok: false,
      error:
        'CSV must include a header row and at least one numeric data row.',
      rowCount: 0,
      points: [],
      peakZScore: 0,
    };
  }

  const delimiter = detectDelimiter(rawLines[0]);
  const rawHeaders = parseDelimitedLine(rawLines[0], delimiter);

  if (rawHeaders.length < 2) {
    return {
      ok: false,
      error:
        'Could not detect multiple columns. Ensure your CSV uses comma, semicolon, or tab delimiters.',
      rowCount: 0,
      points: [],
      peakZScore: 0,
    };
  }

  const parsedRows = rawLines
    .slice(1)
    .map((line) => parseDelimitedLine(line, delimiter));

  const mapping = detectColumnMapping(rawHeaders, parsedRows.slice(0, 10));
  const hasAnyMappedSensor = Object.values(mapping.fieldIdx).some(
    (idx) => idx !== null,
  );

  if (!hasAnyMappedSensor) {
    return {
      ok: false,
      error:
        'No numeric telemetry columns were found in this CSV file. Include at least one numeric metric column.',
      rowCount: 0,
      points: [],
      peakZScore: 0,
    };
  }

  const scoredPoints: TelemetryPoint[] = [];
  let peakZScore = 0;
  let skippedRows = 0;

  for (let i = 0; i < parsedRows.length; i += 1) {
    const cells = parsedRows[i];

    const vibParsed =
      mapping.fieldIdx.vibrationRms !== null
        ? parseNumericCell(cells[mapping.fieldIdx.vibrationRms])
        : machine.baseline.vibrationRms;

    let tempParsed =
      mapping.fieldIdx.temperatureC !== null
        ? parseNumericCell(cells[mapping.fieldIdx.temperatureC])
        : machine.baseline.temperatureC;

    let curParsed =
      mapping.fieldIdx.currentA !== null
        ? parseNumericCell(cells[mapping.fieldIdx.currentA])
        : machine.baseline.currentA;

    const rpmParsed =
      mapping.fieldIdx.rpm !== null
        ? parseNumericCell(cells[mapping.fieldIdx.rpm])
        : machine.baseline.rpm;

    // Skip non-numeric summary/unit rows (common in HWiNFO or PerfMon exports)
    const mappedValues = [
      mapping.fieldIdx.vibrationRms !== null ? vibParsed : 0,
      mapping.fieldIdx.temperatureC !== null ? tempParsed : 0,
      mapping.fieldIdx.currentA !== null ? curParsed : 0,
      mapping.fieldIdx.rpm !== null ? rpmParsed : 0,
    ];
    if (mappedValues.some((v) => v === null)) {
      skippedRows += 1;
      continue;
    }

    if (tempParsed !== null && mapping.isTempFahrenheit) {
      tempParsed = ((tempParsed - 32) * 5) / 9;
    }

    if (curParsed !== null && mapping.isLoadPercentForCurrent) {
      // Map 0–100% CPU/power utilization proportionally around machine baseline current
      const clampedRatio = Math.max(0, Math.min(2, curParsed / 50));
      curParsed = machine.baseline.currentA * (0.65 + clampedRatio * 0.35);
    }

    const timestampRaw =
      mapping.timestampIdx !== null ? cells[mapping.timestampIdx] : '';
    const timestamp =
      timestampRaw && timestampRaw.length > 0
        ? timestampRaw.slice(-12)
        : `Row-${scoredPoints.length + 1}`;

    const { scoredPoint } = evaluateTelemetryPoint(
      {
        timestamp,
        vibrationRms: Number((vibParsed ?? machine.baseline.vibrationRms).toFixed(2)),
        temperatureC: Number((tempParsed ?? machine.baseline.temperatureC).toFixed(1)),
        currentA: Number((curParsed ?? machine.baseline.currentA).toFixed(1)),
        rpm: Math.round(rpmParsed ?? machine.baseline.rpm),
      },
      scoredPoints,
      machine,
    );

    if (scoredPoint.zScore > peakZScore) {
      peakZScore = scoredPoint.zScore;
    }
    scoredPoints.push(scoredPoint);
  }

  if (scoredPoints.length === 0) {
    return {
      ok: false,
      error:
        'No valid numeric rows could be parsed from this CSV file.',
      rowCount: 0,
      points: [],
      peakZScore: 0,
    };
  }

  const { analysis, oee } = analyzeMachine({
    ...machine,
    telemetry: scoredPoints,
  });

  return {
    ok: true,
    rowCount: scoredPoints.length,
    skippedRows,
    mappingSummary: mapping.summary,
    points: scoredPoints,
    peakZScore,
    analysis,
    oee,
  };
}

export function generateSampleFaultCsv(machine: Machine): string {
  const { baseline } = machine;
  const rows: string[] = [
    'timestamp,vibrationRms,temperatureC,currentA,rpm',
  ];

  const baseSeconds = 9 * 3600; // 09:00:00
  const totalRows = 25;

  for (let i = 0; i < totalRows; i += 1) {
    const totalSec = baseSeconds + i * 5;
    const hh = String(Math.floor(totalSec / 3600)).padStart(2, '0');
    const mm = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
    const ss = String(totalSec % 60).padStart(2, '0');
    const ts = `${hh}:${mm}:${ss}`;

    const wave = Math.sin(i * 1.3) * 0.015;
    let vib = baseline.vibrationRms * (1 + wave);
    let temp = baseline.temperatureC + Math.cos(i * 0.9) * 0.4;
    let cur = baseline.currentA * (1 + wave * 0.8);
    let rpm = baseline.rpm * (1 + wave * 0.25);

    // Rows 10..24 simulate progressive bearing wear & secondary heating
    if (i >= 10) {
      const progress = (i - 9) / 15; // 0.067 -> 1.0
      vib += baseline.vibrationRms * (1.25 * progress * progress + 0.15 * progress);
      temp += baseline.temperatureC * (0.28 * progress);
      cur += baseline.currentA * (0.14 * progress);
      rpm -= baseline.rpm * (0.045 * progress);
    }

    rows.push(
      `${ts},${vib.toFixed(2)},${temp.toFixed(1)},${cur.toFixed(1)},${Math.round(rpm)}`,
    );
  }

  return rows.join('\n');
}

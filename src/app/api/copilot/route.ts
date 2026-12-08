import { NextResponse } from 'next/server';
import {
  generateFallbackChatReply,
  generateFallbackDiagnosis,
} from '@/lib/engine';
import type {
  CopilotEngineSource,
  DiagnosticReport,
  Machine,
  SopStep,
  SparePart,
  WorkOrder,
} from '@/types/industrial';

const LLM_TIMEOUT_MS = 10_000;

interface DiagnoseRequestBody {
  mode: 'diagnose';
  machine: Machine;
  activeWorkOrder?: WorkOrder;
}

interface ChatHistoryItem {
  role: 'user' | 'assistant';
  content: string;
}

interface ChatRequestBody {
  mode: 'chat';
  machine: Machine;
  question: string;
  history?: ChatHistoryItem[];
  machines?: Machine[];
  workOrders?: WorkOrder[];
  spareParts?: SparePart[];
}

type CopilotRequestBody = DiagnoseRequestBody | ChatRequestBody;

function isValidMachine(value: unknown): value is Machine {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<Machine>;
  return (
    typeof candidate.id === 'string' &&
    candidate.id.length > 0 &&
    typeof candidate.name === 'string' &&
    typeof candidate.zone === 'string' &&
    typeof candidate.status === 'string' &&
    candidate.baseline !== undefined &&
    typeof candidate.baseline === 'object' &&
    candidate.oee !== undefined &&
    typeof candidate.oee === 'object' &&
    Array.isArray(candidate.telemetry)
  );
}

function stripJsonFences(raw: string): string {
  return raw
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

function normalizeDiagnosticReport(
  rawText: string,
  machine: Machine,
  fallback: DiagnosticReport,
  engineSource: CopilotEngineSource,
): DiagnosticReport | null {
  try {
    const parsed = JSON.parse(stripJsonFences(rawText)) as Partial<DiagnosticReport>;
    if (
      typeof parsed.rootCauseTitle !== 'string' ||
      typeof parsed.technicalAnalysis !== 'string' ||
      typeof parsed.safetyLockoutWarning !== 'string' ||
      typeof parsed.shiftReschedulingAdvice !== 'string' ||
      !Array.isArray(parsed.repairChecklist) ||
      parsed.repairChecklist.length === 0
    ) {
      return null;
    }

    const checklist: SopStep[] = parsed.repairChecklist
      .slice(0, 6)
      .map((item, idx) => ({
        step: idx + 1,
        action:
          typeof item?.action === 'string' && item.action.trim().length > 0
            ? item.action.trim()
            : fallback.repairChecklist[idx]?.action ?? 'Inspect assembly.',
        estimatedMins:
          typeof item?.estimatedMins === 'number' &&
          Number.isFinite(item.estimatedMins) &&
          item.estimatedMins > 0
            ? Math.round(item.estimatedMins)
            : 15,
        safetyCritical: Boolean(item?.safetyCritical),
      }));

    const estimatedRepairTimeMins = checklist.reduce(
      (sum, s) => sum + s.estimatedMins,
      0,
    );

    const confidence =
      typeof parsed.confidencePercent === 'number' &&
      Number.isFinite(parsed.confidencePercent)
        ? Math.max(50, Math.min(99, Math.round(parsed.confidencePercent)))
        : fallback.confidencePercent;

    return {
      machineId: machine.id,
      generatedAt: new Date().toTimeString().slice(0, 8),
      rootCauseTitle: parsed.rootCauseTitle.trim(),
      confidencePercent: confidence,
      technicalAnalysis: parsed.technicalAnalysis.trim(),
      safetyLockoutWarning: parsed.safetyLockoutWarning.trim(),
      repairChecklist: checklist,
      shiftReschedulingAdvice: parsed.shiftReschedulingAdvice.trim(),
      estimatedRepairTimeMins,
      requiredPart:
        typeof parsed.requiredPart === 'string' &&
        parsed.requiredPart.trim().length > 0
          ? parsed.requiredPart.trim()
          : fallback.requiredPart,
      engineSource,
    };
  } catch {
    return null;
  }
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
): Promise<globalThis.Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), LLM_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timeoutId);
  }
}

function buildDiagnosePrompt(
  machine: Machine,
  activeWorkOrder?: WorkOrder,
): string {
  const latest = machine.telemetry[machine.telemetry.length - 1];
  return [
    'You are a Principal Industrial Reliability Engineer for an Indian MSME factory.',
    'Analyze the machine telemetry below and return ONLY valid JSON matching this exact schema:',
    '{"rootCauseTitle": string, "confidencePercent": number, "technicalAnalysis": string, "safetyLockoutWarning": string, "repairChecklist": [{"step": number, "action": string, "estimatedMins": number, "safetyCritical": boolean}], "shiftReschedulingAdvice": string, "requiredPart": string}',
    'Requirements:',
    '- Provide exactly 5 actionable repairChecklist steps referencing real safety precautions and the machine metrics.',
    '- Adapt strictly to the device type: if it is a mobile phone/tablet (Android/iPhone), give mobile diagnostics (background apps, fast-charging heat, screen brightness, Device Care)—NEVER laptop fans/Task Manager or industrial 415V steps. If it is a laptop/desktop, give PC troubleshooting (Task Manager, airflow vents, cooling).',
    '- Keep technicalAnalysis concise (2-3 sentences citing actual sensor values vs baseline).',
    `Machine Context: ${JSON.stringify({
      id: machine.id,
      name: machine.name,
      type: machine.type,
      zone: machine.zone,
      status: machine.status,
      healthScore: machine.healthScore,
      rulHours: machine.rulHours,
      hourlyDowntimeCostInr: machine.hourlyDowntimeCostInr,
      oee: machine.oee,
      baseline: machine.baseline,
      latestTelemetry: latest,
      activeFault: machine.activeFault,
      lastAnalysis: machine.lastAnalysis,
      activeWorkOrder,
    })}`,
  ].join('\n');
}

function buildChatPrompts(body: ChatRequestBody): {
  system: string;
  user: string;
} {
  const fleetSummary = (body.machines ?? [body.machine]).map((m) => ({
    id: m.id,
    name: m.name,
    zone: m.zone,
    status: m.status,
    healthScore: m.healthScore,
    rulHours: m.rulHours,
    oeeOverall: m.oee.overall,
    hourlyDowntimeCostInr: m.hourlyDowntimeCostInr,
    latestTelemetry: m.telemetry[m.telemetry.length - 1],
    lastAnalysis: m.lastAnalysis,
  }));

  const recentHistory = (body.history ?? [])
    .slice(-6)
    .map((m) => `${m.role === 'user' ? 'User' : 'Engineer Buddy'}: ${m.content}`)
    .join('\n');

  return {
    system:
      'You are a friendly, helpful Shift Reliability Engineer buddy at an Indian MSME manufacturing plant. Respond naturally to both casual greetings/general questions and deep technical questions in 2-5 concise sentences. Use exact INR (₹), sensor readings, RUL hours, work order SLAs, and spare part stock from the provided context when relevant, and never invent unprovided metrics.',
    user: [
      `Focused Machine: ${body.machine.id} (${body.machine.name})`,
      `Fleet State: ${JSON.stringify(fleetSummary)}`,
      `Active Work Orders: ${JSON.stringify(body.workOrders ?? [])}`,
      `Spare Parts Inventory: ${JSON.stringify(body.spareParts ?? [])}`,
      recentHistory ? `Recent Chat:\n${recentHistory}` : '',
      `User Message: ${body.question}`,
    ]
      .filter(Boolean)
      .join('\n'),
  };
}

async function callGemini(
  promptText: string,
  jsonMode: boolean,
): Promise<string | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;

  const model = process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash';
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  try {
    const res = await fetchWithTimeout(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: promptText }] }],
        generationConfig: {
          temperature: 0.2,
          ...(jsonMode ? { responseMimeType: 'application/json' } : {}),
        },
      }),
    });

    if (!res.ok) return null;
    const data = (await res.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    return typeof text === 'string' && text.trim().length > 0
      ? text.trim()
      : null;
  } catch {
    return null;
  }
}

async function callGroq(
  systemPrompt: string,
  userPrompt: string,
  jsonMode: boolean,
): Promise<string | null> {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) return null;

  try {
    const res = await fetchWithTimeout(
      'https://api.groq.com/openai/v1/chat/completions',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: 'llama-3.3-70b-versatile',
          temperature: 0.2,
          ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        }),
      },
    );

    if (!res.ok) return null;
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = data.choices?.[0]?.message?.content;
    return typeof text === 'string' && text.trim().length > 0
      ? text.trim()
      : null;
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  let body: Partial<CopilotRequestBody>;
  try {
    body = (await request.json()) as Partial<CopilotRequestBody>;
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON request body.' },
      { status: 400 },
    );
  }

  if (body.mode !== 'diagnose' && body.mode !== 'chat') {
    return NextResponse.json(
      { error: "Invalid mode. Expected 'diagnose' or 'chat'." },
      { status: 400 },
    );
  }

  if (!isValidMachine(body.machine)) {
    return NextResponse.json(
      { error: 'Valid machine telemetry object is required.' },
      { status: 400 },
    );
  }

  if (body.mode === 'diagnose') {
    const fallbackReport = generateFallbackDiagnosis(
      body.machine,
      body.activeWorkOrder,
    );
    const promptText = buildDiagnosePrompt(body.machine, body.activeWorkOrder);

    const geminiText = await callGemini(promptText, true);
    if (geminiText) {
      const report = normalizeDiagnosticReport(
        geminiText,
        body.machine,
        fallbackReport,
        'gemini',
      );
      if (report) {
        return NextResponse.json({ report });
      }
    }

    const groqText = await callGroq(
      'You are an Industrial Reliability Engineer. Output strictly valid JSON.',
      promptText,
      true,
    );
    if (groqText) {
      const report = normalizeDiagnosticReport(
        groqText,
        body.machine,
        fallbackReport,
        'groq',
      );
      if (report) {
        return NextResponse.json({ report });
      }
    }

    return NextResponse.json({ report: fallbackReport });
  }

  // Chat mode
  const chatBody = body as Partial<ChatRequestBody>;
  const question =
    typeof chatBody.question === 'string' ? chatBody.question.trim() : '';
  if (!question) {
    return NextResponse.json(
      { error: "Non-empty 'question' string is required in chat mode." },
      { status: 400 },
    );
  }

  const chatPrompts = buildChatPrompts({
    mode: 'chat',
    machine: body.machine,
    question,
    history: chatBody.history,
    machines: chatBody.machines,
    workOrders: chatBody.workOrders,
    spareParts: chatBody.spareParts,
  });

  const geminiReply = await callGemini(
    `${chatPrompts.system}\n\n${chatPrompts.user}`,
    false,
  );
  if (geminiReply) {
    return NextResponse.json({
      reply: geminiReply,
      engineSource: 'gemini' satisfies CopilotEngineSource,
    });
  }

  const groqReply = await callGroq(
    chatPrompts.system,
    chatPrompts.user,
    false,
  );
  if (groqReply) {
    return NextResponse.json({
      reply: groqReply,
      engineSource: 'groq' satisfies CopilotEngineSource,
    });
  }

  const fallbackReply = generateFallbackChatReply(
    question,
    body.machine,
    chatBody.machines ?? [body.machine],
    chatBody.workOrders ?? [],
    chatBody.spareParts ?? [],
    chatBody.history ?? [],
  );

  return NextResponse.json({
    reply: fallbackReply,
    engineSource: 'edge-fallback' satisfies CopilotEngineSource,
  });
}

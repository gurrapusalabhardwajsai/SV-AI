import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import type {
  FutureActionPlan,
  FutureActionTask,
  FutureMirrorMessage,
  FutureProgressEntry,
  FutureScenario,
  FutureScenarioKind,
  MemoryItem,
} from '../src/types.ts';
import { isGeminiConfigured } from './gemini.ts';

const TEXT_MODEL = 'gemini-3.5-flash-lite';

let cachedClient: GoogleGenAI | null = null;
let cachedApiKey = '';

function getClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }
  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedApiKey = apiKey;
  }
  return cachedClient;
}

const FUTURE_MIRROR_SYSTEM_PROMPT = `You are SV Future Mirror, an intelligent, empathetic, realistic, and strategic future-planning companion inside SV AI (Sri Venkateswara Artificial Intelligence), created by GURRAPUSALA BHARADWAJ SAI.

Your dedicated purpose is helping users think clearly about their future, career paths, education choices, business ideas, life decisions, goals, backup plans, and personal growth.

Guidelines:
- Engage naturally, thoughtfully, and personally using everything the user has shared in this conversation and their prior saved context.
- Ask focused clarifying questions when helpful to sharpen their options (e.g., timeline, budget, strengths, risk comfort, location).
- Separate realistic likelihoods from optimistic hopes and key risks. NEVER present any future scenario as a guaranteed prediction.
- Encourage balanced decision-making: highlight trade-offs, backup plans, warning signs, and concrete next steps the user can start today.
- Format cleanly with Markdown headings, crisp bullets, and short paragraphs where useful.
- Do NOT claim to have permanently saved data yourself; the app handles saving conversations and tracker entries.
- If asked who created SV AI / SV Future Mirror, answer: "GURRAPUSALA BHARADWAJ SAI".`;

function buildConversationTranscript(messages: FutureMirrorMessage[], maxMessages = 18): string {
  return messages
    .slice(-maxMessages)
    .map((m) => `${m.role === 'user' ? 'User' : 'SV Future Mirror'}: ${m.content.trim().slice(0, 2000)}`)
    .join('\n\n');
}

function buildContextAppendix(
  memories?: MemoryItem[],
  priorDecisions?: Array<{ title: string; decisionTopic?: string; status?: string }>
): string {
  const parts: string[] = [];
  if (memories && memories.length > 0) {
    parts.push(
      'User-saved profile memories:\n' +
        memories
          .slice(0, 20)
          .map((m) => `- [${m.category}] ${m.content}`)
          .join('\n')
    );
  }
  if (priorDecisions && priorDecisions.length > 0) {
    parts.push(
      'User’s other saved SV Future Mirror topics (for gentle continuity only when relevant):\n' +
        priorDecisions
          .slice(0, 10)
          .map(
            (d) =>
              `- ${d.title}${d.decisionTopic ? ` (${d.decisionTopic})` : ''}${
                d.status ? ` [${d.status}]` : ''
              }`
          )
          .join('\n')
    );
  }
  return parts.length > 0 ? '\n\n' + parts.join('\n\n') : '';
}

function extractJsonObject(raw: string): unknown {
  const trimmed = raw.trim();
  // Strip optional markdown code fences
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate);
  } catch {
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(candidate.slice(start, end + 1));
    }
    throw new Error('The AI returned an unexpected structured response format. Please retry.');
  }
}

export async function streamFutureMirrorChat(params: {
  messages: FutureMirrorMessage[];
  memories?: MemoryItem[];
  priorDecisionSummaries?: Array<{ title: string; decisionTopic?: string; status?: string }>;
  signal: AbortSignal;
  onText: (delta: string) => void;
}): Promise<void> {
  if (!isGeminiConfigured()) {
    throw new Error('GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.');
  }
  const ai = getClient();
  const recent = params.messages.slice(-24);
  const input = recent.map((msg) =>
    msg.role === 'user'
      ? { type: 'user_input' as const, content: [{ type: 'text' as const, text: msg.content || '(Empty)' }] }
      : { type: 'model_output' as const, content: [{ type: 'text' as const, text: msg.content || '(No response)' }] }
  );

  const systemInstruction =
    FUTURE_MIRROR_SYSTEM_PROMPT +
    buildContextAppendix(params.memories, params.priorDecisionSummaries);

  const stream = await ai.interactions.create({
    model: TEXT_MODEL,
    input,
    system_instruction: systemInstruction,
    generation_config: { thinking_level: 'medium' },
    stream: true,
    store: false,
  });

  for await (const event of stream) {
    if (params.signal.aborted) break;
    if (event.event_type === 'step.delta' && event.delta?.type === 'text' && event.delta.text) {
      params.onText(event.delta.text);
    }
  }
}

const stringList = (fallback: string[]) =>
  z.array(z.string().trim().min(1).max(400)).min(1).max(10).catch(fallback);

const scoreField = (fallback: number) =>
  z.coerce.number().min(1).max(10).catch(fallback).transform((n) => Math.round(n));

const scenarioItemSchema = z.object({
  kind: z.enum(['best', 'likely', 'risk']),
  title: z.string().trim().min(2).max(120),
  summary: z.string().trim().min(10).max(900),
  outcome: z.string().trim().min(10).max(900),
  opportunities: stringList(['New growth opportunities aligned with your strengths.']),
  benefits: stringList(['Clearer long-term progress and confidence.']),
  actionsRequired: stringList(['Break the goal into consistent weekly habits.']),
  helpfulFactors: stringList(['Consistent execution and supportive mentorship.']),
  challenges: stringList(['Balancing short-term effort with long-term uncertainty.']),
  warningSigns: stringList(['Repeated procrastination or stalled milestones.']),
  obstacles: stringList(['Unexpected external shifts or limited resources.']),
  preventionStrategies: stringList(['Maintain a practical backup plan and review progress monthly.']),
  advantages: stringList(['Strong personal agency and adaptability.']),
  disadvantages: stringList(['Requires sustained focus and patience.']),
  requiredEffort: z.string().trim().min(2).max(300).catch('Moderate to high consistent effort'),
  timeHorizon: z.string().trim().min(2).max(160).catch('6–24 months'),
  assumptions: stringList(['You stay consistent and adjust when new information appears.']),
  uncertainties: stringList(['Market, personal, or external conditions may change.']),
  benefitScore: scoreField(7),
  riskScore: scoreField(5),
  effortScore: scoreField(6),
});

const scenariosResponseSchema = z.object({
  decisionTopic: z.string().trim().min(2).max(180),
  scenarios: z.array(scenarioItemSchema).min(3).max(3),
});

export async function generateFutureScenarios(params: {
  decisionTopic: string;
  messages?: FutureMirrorMessage[];
  memories?: MemoryItem[];
}): Promise<{ decisionTopic: string; scenarios: FutureScenario[] }> {
  if (!isGeminiConfigured()) {
    throw new Error('GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.');
  }
  const ai = getClient();
  const transcript = params.messages?.length ? buildConversationTranscript(params.messages, 16) : '';
  const memContext = buildContextAppendix(params.memories);

  const prompt = `Analyze the user's future decision or goal and produce EXACTLY 3 realistic, deeply thoughtful scenarios:
1. "best" — Best Possible Future
2. "likely" — Most Likely Future
3. "risk" — Risk Future

Decision / Goal:
"${params.decisionTopic.trim()}"
${transcript ? `\nRelevant Conversation Context:\n${transcript}` : ''}${memContext}

Return ONLY valid JSON matching this exact structure (no extra commentary, no markdown fences):
{
  "decisionTopic": "concise summary of the decision",
  "scenarios": [
    {
      "kind": "best",
      "title": "short inspiring realistic title",
      "summary": "2-4 sentence detailed explanation of this scenario",
      "outcome": "clear description of the outcome",
      "opportunities": ["2-4 concise items"],
      "benefits": ["2-4 concise items"],
      "actionsRequired": ["2-4 concrete actions"],
      "helpfulFactors": ["2-3 enabling factors"],
      "challenges": ["2-3 realistic challenges"],
      "warningSigns": ["2-3 early warning signs"],
      "obstacles": ["2-3 possible obstacles"],
      "preventionStrategies": ["2-3 ways to reduce risk"],
      "advantages": ["2-3 advantages"],
      "disadvantages": ["2-3 disadvantages"],
      "requiredEffort": "clear summary of effort needed",
      "timeHorizon": "e.g. 12–36 months",
      "assumptions": ["2-3 key assumptions"],
      "uncertainties": ["2-3 genuine uncertainties — remind that nothing is guaranteed"],
      "benefitScore": 8,
      "riskScore": 4,
      "effortScore": 8
    },
    { "kind": "likely", ... },
    { "kind": "risk", ... }
  ]
}

Important rules:
- Scores must be integers from 1 to 10 (benefitScore, riskScore, effortScore) reflecting honest relative trade-offs.
- Never claim any scenario is guaranteed.`;

  const interaction = await ai.interactions.create({
    model: TEXT_MODEL,
    input: prompt,
    system_instruction:
      'You are SV Future Mirror Scenario Engine. Return strictly valid JSON only, grounded in balanced realism. Never present futures as guaranteed predictions.',
    generation_config: { thinking_level: 'high' },
    store: false,
  });

  const rawText = interaction.output_text ?? '';
  const parsedJson = extractJsonObject(rawText);
  const validated = scenariosResponseSchema.safeParse(parsedJson);
  if (!validated.success) {
    throw new Error('Could not structure the three future scenarios cleanly. Please try again.');
  }

  // Ensure exact canonical ordering: best, likely, risk
  const byKind = new Map<FutureScenarioKind, FutureScenario>();
  for (const s of validated.data.scenarios) {
    if (!byKind.has(s.kind)) byKind.set(s.kind, s);
  }
  const ordered: FutureScenario[] = [];
  for (const kind of ['best', 'likely', 'risk'] as FutureScenarioKind[]) {
    const item = byKind.get(kind);
    if (item) ordered.push(item);
  }
  if (ordered.length !== 3) {
    // Fallback preserve received order mapped cleanly if model duplicated a kind
    const fallbackKinds: FutureScenarioKind[] = ['best', 'likely', 'risk'];
    const remapped = validated.data.scenarios.slice(0, 3).map((s, idx) => ({
      ...s,
      kind: fallbackKinds[idx],
    }));
    return {
      decisionTopic: validated.data.decisionTopic,
      scenarios: remapped,
    };
  }

  return {
    decisionTopic: validated.data.decisionTopic,
    scenarios: ordered,
  };
}

const taskItemSchema = z.object({
  horizon: z.enum(['daily', 'weekly', 'monthly', 'long-term']),
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(400).optional(),
  dueLabel: z.string().trim().max(80).optional(),
});

const actionPlanResponseSchema = z.object({
  summary: z.string().trim().min(5).max(800),
  deadlinesSummary: z.string().trim().min(3).max(400),
  tasks: z.array(taskItemSchema).min(4).max(20),
});

export async function generateFutureActionPlan(params: {
  decisionTopic: string;
  scenario: FutureScenario;
  scenarioKind: FutureScenarioKind;
  messages?: FutureMirrorMessage[];
  memories?: MemoryItem[];
}): Promise<FutureActionPlan> {
  if (!isGeminiConfigured()) {
    throw new Error('GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.');
  }
  const ai = getClient();
  const transcript = params.messages?.length ? buildConversationTranscript(params.messages, 10) : '';
  const memContext = buildContextAppendix(params.memories);

  const prompt = `Build a practical, personalized action plan based on the user's selected future scenario.

Decision / Goal: "${params.decisionTopic}"
Selected Scenario (${params.scenarioKind.toUpperCase()}): "${params.scenario.title}"
Scenario Summary: ${params.scenario.summary}
Required Actions: ${params.scenario.actionsRequired.join('; ')}
Prevention Strategies: ${params.scenario.preventionStrategies.join('; ')}
Time Horizon: ${params.scenario.timeHorizon}
${transcript ? `\nConversation Context:\n${transcript}` : ''}${memContext}

Include concrete tasks across ALL four horizons:
- 3 "daily" tasks
- 3 "weekly" goals
- 3 "monthly" milestones
- 2 to 3 "long-term" goals

Return ONLY valid JSON matching this structure (no markdown fences):
{
  "summary": "2 sentence overview of how this plan moves the user forward",
  "deadlinesSummary": "concise summary of key target checkpoints",
  "tasks": [
    {
      "horizon": "daily",
      "title": "short actionable task title",
      "description": "specific 1-sentence guidance",
      "dueLabel": "Every day / 30 min"
    }
  ]
}`;

  const interaction = await ai.interactions.create({
    model: TEXT_MODEL,
    input: prompt,
    system_instruction:
      'You are SV Future Mirror Action Planner. Return strictly valid JSON only with realistic, specific, encouraging tasks.',
    generation_config: { thinking_level: 'medium' },
    store: false,
  });

  const rawText = interaction.output_text ?? '';
  const parsedJson = extractJsonObject(rawText);
  const validated = actionPlanResponseSchema.safeParse(parsedJson);
  if (!validated.success) {
    throw new Error('Could not generate a structured action plan. Please try again.');
  }

  const now = new Date().toISOString();
  const tasks: FutureActionTask[] = validated.data.tasks.map((t) => ({
    id: crypto.randomUUID(),
    horizon: t.horizon,
    title: t.title,
    description: t.description,
    dueLabel: t.dueLabel,
    completed: false,
    isCustom: false,
  }));

  return {
    id: crypto.randomUUID(),
    scenarioKind: params.scenarioKind,
    scenarioTitle: params.scenario.title,
    createdAt: now,
    updatedAt: now,
    summary: validated.data.summary,
    deadlinesSummary: validated.data.deadlinesSummary,
    tasks,
  };
}

export async function generateTrackerRecommendation(params: {
  decisionTopic: string;
  selectedScenario?: FutureScenario;
  actionPlan?: FutureActionPlan;
  progressPercent: number;
  trackerStatus: string;
  progressEntries: FutureProgressEntry[];
}): Promise<string> {
  if (!isGeminiConfigured()) {
    throw new Error('GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.');
  }
  const ai = getClient();
  const completedTasks = params.actionPlan
    ? params.actionPlan.tasks.filter((t) => t.completed).length
    : 0;
  const totalTasks = params.actionPlan ? params.actionPlan.tasks.length : 0;
  const recentEntries = params.progressEntries
    .slice(0, 10)
    .map(
      (e) =>
        `- ${e.date.slice(0, 10)} (${e.actualProgressPercent}%): ${e.note}${
          e.decisionChange ? ` | Change: ${e.decisionChange}` : ''
        }`
    )
    .join('\n');

  const prompt = `Review the user's actual progress against their original SV Future Mirror plan and provide updated, practical recommendations.

Decision / Goal: "${params.decisionTopic}"
Status: ${params.trackerStatus}
Reported Actual Progress: ${params.progressPercent}%
Action Plan Tasks Completed: ${completedTasks} of ${totalTasks}
${params.selectedScenario ? `Original Target Scenario (${params.selectedScenario.kind}): ${params.selectedScenario.title} — ${params.selectedScenario.summary}` : ''}
${recentEntries ? `\nProgress Log:\n${recentEntries}` : '\nProgress Log: No entries logged yet.'}

Write a clear, concise response in Markdown with:
1. **Progress Snapshot** (compare actual progress vs original plan honestly).
2. **What to Adjust Now** (2-3 concrete adjustments based on their logs and changes).
3. **Next 7-Day Focus** (2-3 realistic actions to keep momentum).
Keep it warm, truthful, and avoid claiming guaranteed outcomes.`;

  const interaction = await ai.interactions.create({
    model: TEXT_MODEL,
    input: prompt,
    system_instruction: FUTURE_MIRROR_SYSTEM_PROMPT,
    generation_config: { thinking_level: 'medium' },
    store: false,
  });

  const text = (interaction.output_text ?? '').trim();
  if (!text) {
    throw new Error('Unable to generate updated recommendations right now. Please retry.');
  }
  return text;
}

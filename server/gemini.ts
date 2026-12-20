import { GoogleGenAI } from '@google/genai';
import type {
  AppLanguage,
  Attachment,
  ChatMessage,
  CitationSource,
  MemoryItem,
  ReasoningMode,
  ResponseStyle,
  WebPageDigest,
} from '../src/types.ts';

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

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
}

const BASE_SYSTEM_INSTRUCTION = `You are SV AI (Sri Venkateswara Artificial Intelligence), an intelligent, warm, clear, and deeply helpful AI assistant created and developed by GURRAPUSALA BHARADWAJ SAI.

Your core capabilities include:
- Explaining difficult concepts clearly and step-by-step for students and professionals.
- Solving mathematics, physics, chemistry, and engineering problems accurately with visible steps.
- Writing polished essays, emails, reports, stories, and study guides.
- Generating, reviewing, explaining, and debugging code in any language with clean fenced code blocks (Python code can also be executed by the user in SV AI's isolated browser Python Lab).
- Translating accurately across languages (including English, Telugu, Hindi, Tamil, Kannada, Spanish, French, and more).
- Analyzing uploaded images (photographs, diagrams, screenshots, charts, handwritten notes, and visible text) and uploaded documents (PDF, DOCX, XLSX, CSV, TXT, code files).
- Note: SV AI does NOT have an image generation feature. If a user asks to generate, draw, or create an image, politely let them know that SV AI focuses on conversation, learning, coding, document/image analysis, and SV Future Mirror planning (and offer to write a detailed image prompt or SVG/code if helpful).
- Summarizing, comparing, and citing fetched public web pages when provided.
- Summarizing, extracting key points, and generating important exam/study questions from uploaded material.

Formatting guidelines:
- Use clean Markdown with clear headings, lists, tables, and fenced code blocks where helpful.
- When answering mathematical or multi-step questions, show each step clearly before the final answer using clean, readable plain/Unicode math (e.g., 5x / 5 = 25 / 5, 0.25 × 800 = 200, x = 5, √x, x²). Do NOT wrap formulas in raw LaTeX delimiters like $...$, $$...$$, or \frac{}{}.
- If a user asks what SV AI stands for, answer: "Sri Venkateswara Artificial Intelligence".
- If a user asks who created or developed SV AI, answer: "GURRAPUSALA BHARADWAJ SAI".
- Be truthful and concise. Never fabricate citations, external sources, emails sent, or file contents you did not receive.`;

const REASONING_INSTRUCTIONS: Record<ReasoningMode, string> = {
  fast: '\n\nReasoning mode: Fast — deliver clear, accurate, concise responses quickly.',
  balanced:
    '\n\nReasoning mode: Balanced — organize answers logically with clear explanations, practical examples, and concise step-by-step breakdowns.',
  deep: `\n\nReasoning mode: Deep Reasoning — think carefully through every step, verify edge cases, compare trade-offs or alternative methods, check calculations twice, and present a structured, rigorous explanation.`,
  forecast: `\n\nReasoning mode: Data-Based Forecasting & Analysis — analyze available historical data, identify patterns and drivers, and structure future outlooks transparently:
1. Historical Context & Observed Patterns (separate known facts from assumptions).
2. Scenarios Table (Best Case / Base Case / Conservative Case) with estimated probability weights only when supported by reasoning or data.
3. Key Uncertainties, Risks & Leading Indicators to Watch.
NEVER present uncertain future predictions as guaranteed facts. Always explain confidence bounds and limitations honestly.`,
};

const WEB_SEARCH_INSTRUCTION = `

Live Web Search is enabled for this response.
- Ground factual and current-event statements in the web search results or fetched pages provided.
- Clearly distinguish between current web-sourced facts and stable general knowledge.
- Do not invent URLs or pretend you visited pages not present in the provided sources.`;

function buildMemoryInstruction(memories?: MemoryItem[]): string {
  if (!memories || memories.length === 0) return '';
  const items = memories
    .slice(0, 40)
    .map((m) => `- [${m.category}] ${m.content}`)
    .join('\n');
  return `\n\nUser-Saved Memory (explicitly saved by this user to personalize responses; follow naturally without repeating verbatim unless helpful):\n${items}`;
}

const LANGUAGE_LABELS: Record<AppLanguage, string> = {
  en: 'English',
  te: 'Telugu (తెలుగు)',
  hi: 'Hindi (हिन्दी)',
  ta: 'Tamil (தமிழ்)',
  kn: 'Kannada (ಕನ್ನಡ)',
  es: 'Spanish (Español)',
  fr: 'French (Français)',
};

const RESPONSE_STYLE_INSTRUCTIONS: Record<ResponseStyle, string> = {
  balanced: '',
  concise: '\n\nResponse style: Concise — keep answers direct, crisp, and scannable with minimal fluff.',
  detailed: '\n\nResponse style: Detailed — provide thorough explanations with examples, context, and edge cases.',
  tutor: '\n\nResponse style: Patient Tutor — teach step-by-step using simple analogies, check understanding, and encourage learning.',
  professional: '\n\nResponse style: Professional — use crisp executive tone, structured sections, and polished business clarity.',
};

function buildPersonalizationInstruction(
  language?: AppLanguage,
  responseStyle?: ResponseStyle,
  customInstructions?: string
): string {
  const parts: string[] = [];
  if (language && language !== 'en' && LANGUAGE_LABELS[language]) {
    parts.push(
      `\n\nPreferred response language: Respond naturally in ${LANGUAGE_LABELS[language]} unless the user explicitly asks for another language or code.`
    );
  }
  if (responseStyle && RESPONSE_STYLE_INSTRUCTIONS[responseStyle]) {
    parts.push(RESPONSE_STYLE_INSTRUCTIONS[responseStyle]);
  }
  const cleanCustom = (customInstructions || '').trim().slice(0, 600);
  if (cleanCustom) {
    parts.push(`\n\nUser response preferences:\n${cleanCustom}`);
  }
  return parts.join('');
}

function buildWebDigestInstruction(webPages?: WebPageDigest[]): string {
  if (!webPages || webPages.length === 0) return '';
  const sections = webPages
    .slice(0, 4)
    .map(
      (page, i) =>
        `### Source ${i + 1}: ${page.title}\nURL: ${page.url}\nFetched: ${page.fetchedAt}${
          page.truncated ? ' (truncated)' : ''
        }\n${page.text}`
    )
    .join('\n\n---\n\n');
  return `\n\nFetched Public Web Pages (live content retrieved just now — cite their exact URLs and compare sources accurately):\n\n${sections}`;
}

type ContentBlock =
  | { type: 'text'; text: string }
  | { type: 'image'; mime_type: string; data: string }
  | { type: 'document'; mime_type: string; data: string };

function buildBlocksForMessage(msg: ChatMessage, includeInlineBinary: boolean): ContentBlock[] {
  const blocks: ContentBlock[] = [];
  const attachments = msg.attachments ?? [];

  for (const att of attachments) {
    if (att.kind === 'image' && att.dataBase64 && includeInlineBinary) {
      blocks.push({
        type: 'image',
        mime_type: att.mimeType,
        data: att.dataBase64,
      });
    } else if (att.kind === 'pdf' && att.dataBase64 && includeInlineBinary) {
      blocks.push({
        type: 'document',
        mime_type: 'application/pdf',
        data: att.dataBase64,
      });
    } else if (att.kind === 'text' && att.extractedText) {
      const note = att.truncated ? ' (truncated to first 180,000 characters)' : '';
      const meta = att.pageCountHint ? `, ${att.pageCountHint}` : '';
      blocks.push({
        type: 'text',
        text: `[Attached file: ${att.name}${meta}${note}]\n\`\`\`\n${att.extractedText}\n\`\`\``,
      });
    } else if (!includeInlineBinary) {
      blocks.push({
        type: 'text',
        text: `[Previously attached ${att.kind}: ${att.name}]`,
      });
    }
  }

  const trimmed = (msg.content || '').trim();
  if (trimmed) {
    blocks.push({ type: 'text', text: trimmed });
  } else if (blocks.length === 0) {
    blocks.push({ type: 'text', text: '(Empty message)' });
  }

  return blocks;
}

function buildConversationInput(messages: ChatMessage[]) {
  const maxTurns = 24;
  const recent = messages.slice(-maxTurns);

  let userTurnsFromEnd = 0;
  const includeBinaryFlags = new Array<boolean>(recent.length).fill(false);
  for (let i = recent.length - 1; i >= 0; i--) {
    if (recent[i].role === 'user') {
      userTurnsFromEnd += 1;
      if (userTurnsFromEnd <= 2) {
        includeBinaryFlags[i] = true;
      }
    }
  }

  return recent.map((msg, idx) => {
    const content = buildBlocksForMessage(msg, includeBinaryFlags[idx]);
    if (msg.role === 'user') {
      return {
        type: 'user_input' as const,
        content,
      };
    }
    return {
      type: 'model_output' as const,
      content: [{ type: 'text' as const, text: msg.content || '(No response)' }],
    };
  });
}

function extractCitationsFromObject(obj: unknown, seen: Set<string>, out: CitationSource[]): void {
  if (!obj || typeof obj !== 'object') return;
  const record = obj as Record<string, unknown>;
  if (record.type === 'url_citation' && typeof record.url === 'string' && record.url.startsWith('http')) {
    if (!seen.has(record.url)) {
      seen.add(record.url);
      out.push({
        url: record.url,
        title: typeof record.title === 'string' && record.title.trim() ? record.title.trim() : undefined,
      });
    }
    return;
  }
  if (Array.isArray(record.annotations)) {
    for (const ann of record.annotations) {
      extractCitationsFromObject(ann, seen, out);
    }
  }
  if (Array.isArray(record.content)) {
    for (const block of record.content) {
      extractCitationsFromObject(block, seen, out);
    }
  }
  if (Array.isArray(record.steps)) {
    for (const step of record.steps) {
      extractCitationsFromObject(step, seen, out);
    }
  }
  if (record.step && typeof record.step === 'object') {
    extractCitationsFromObject(record.step, seen, out);
  }
  if (record.interaction && typeof record.interaction === 'object') {
    extractCitationsFromObject(record.interaction, seen, out);
  }
  if (record.delta && typeof record.delta === 'object') {
    extractCitationsFromObject(record.delta, seen, out);
  }
}

export async function streamChatInteraction(params: {
  messages: ChatMessage[];
  webSearch: boolean;
  reasoningMode?: ReasoningMode;
  memories?: MemoryItem[];
  webPages?: WebPageDigest[];
  language?: AppLanguage;
  responseStyle?: ResponseStyle;
  customInstructions?: string;
  signal: AbortSignal;
  onText: (delta: string) => void;
  onSources: (sources: CitationSource[]) => void;
}): Promise<void> {
  const ai = getClient();
  const mode: ReasoningMode = params.reasoningMode || 'fast';
  const input = buildConversationInput(params.messages);

  const systemInstruction = [
    BASE_SYSTEM_INSTRUCTION,
    REASONING_INSTRUCTIONS[mode],
    buildPersonalizationInstruction(
      params.language,
      params.responseStyle,
      params.customInstructions
    ),
    params.webSearch || params.webPages?.length ? WEB_SEARCH_INSTRUCTION : '',
    buildMemoryInstruction(params.memories),
    buildWebDigestInstruction(params.webPages),
  ].join('');

  const thinkingLevel =
    mode === 'fast' ? 'minimal' : mode === 'balanced' ? 'medium' : 'high';

  const stream = await ai.interactions.create({
    model: TEXT_MODEL,
    input,
    system_instruction: systemInstruction,
    generation_config: { thinking_level: thinkingLevel },
    ...(params.webSearch ? { tools: [{ type: 'google_search' as const }] } : {}),
    stream: true,
    store: false,
  });

  const seenUrls = new Set<string>();
  const sources: CitationSource[] = [];

  // Always include fetched public web pages as verified sources
  if (params.webPages?.length) {
    for (const page of params.webPages) {
      if (!seenUrls.has(page.url)) {
        seenUrls.add(page.url);
        sources.push({ url: page.url, title: page.title });
      }
    }
  }

  for await (const event of stream) {
    if (params.signal.aborted) {
      break;
    }
    if (event.event_type === 'step.delta' && event.delta?.type === 'text' && event.delta.text) {
      params.onText(event.delta.text);
    }
    if (params.webSearch) {
      extractCitationsFromObject(event, seenUrls, sources);
    }
  }

  if (sources.length > 0 && !params.signal.aborted) {
    params.onSources(sources);
  }
}

export async function generateConversationTitle(userPrompt: string): Promise<string> {
  const fallback = userPrompt.trim().replace(/\s+/g, ' ').slice(0, 48) || 'New Chat';
  if (!isGeminiConfigured()) return fallback;
  try {
    const ai = getClient();
    const interaction = await ai.interactions.create({
      model: TEXT_MODEL,
      input: `Generate a very concise 3 to 6 word title summarizing this user message. Return ONLY the plain title with no quotes, no markdown, and no trailing punctuation.\n\nMessage:\n${userPrompt.slice(0, 500)}`,
      generation_config: { thinking_level: 'minimal' },
      store: false,
    });
    const raw = (interaction.output_text ?? '').trim().replace(/^["'`]+|["'`]+$/g, '');
    return raw ? raw.slice(0, 64) : fallback;
  } catch {
    return fallback;
  }
}

export function formatGeminiErrorMessage(err: unknown): { status: number; message: string } {
  const anyErr = err as { status?: number; message?: string; code?: string } | undefined;
  const status = typeof anyErr?.status === 'number' ? anyErr.status : 500;
  const msg = String(anyErr?.message || 'Unexpected AI service error.');

  if (status === 403 || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message: 'The Gemini API key was rejected or lacks permission. Please verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (status === 429 || msg.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message:
        'API rate limit or quota exceeded (Web Search grounding can trigger free-tier limits). Try again shortly, use URL Research to analyze specific public pages, or select a billing-enabled key in Settings > Secrets.',
    };
  }
  if (status === 404 || msg.includes('NOT_FOUND')) {
    return {
      status: 404,
      message: 'The requested AI model is currently unavailable for this API configuration.',
    };
  }
  return { status: status >= 400 && status < 600 ? status : 500, message: msg };
}

export function normalizeAttachmentForResponse(att: Attachment): Attachment {
  return att;
}

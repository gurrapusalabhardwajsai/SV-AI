import type {
  FutureActionPlan,
  FutureMirrorConversation,
  FutureMirrorMessage,
  FutureProgressEntry,
  FutureScenario,
  FutureScenarioKind,
} from '../types.ts';
import { authHeaders } from './api.ts';

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!res.ok) {
    const msg =
      (data as { error?: string } | null)?.error ||
      `Request failed (${res.status}).`;
    throw new Error(msg);
  }
  return data as T;
}

export async function listFutureConversationsApi(): Promise<FutureMirrorConversation[]> {
  const res = await fetch('/api/future-mirror/conversations', {
    credentials: 'include',
    headers: authHeaders(),
  });
  const data = await parseJsonOrThrow<{ conversations: FutureMirrorConversation[] }>(res);
  return data.conversations;
}

export async function saveFutureConversationApi(
  conv: FutureMirrorConversation
): Promise<FutureMirrorConversation> {
  const res = await fetch('/api/future-mirror/conversations', {
    method: 'POST',
    credentials: 'include',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(conv),
  });
  const data = await parseJsonOrThrow<{ conversation: FutureMirrorConversation }>(res);
  return data.conversation;
}

export async function deleteFutureConversationApi(id: string): Promise<void> {
  const res = await fetch(`/api/future-mirror/conversations/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: authHeaders(),
  });
  await parseJsonOrThrow<{ ok: boolean }>(res);
}

export async function streamFutureMirrorChatApi(params: {
  messages: FutureMirrorMessage[];
  priorDecisionSummaries?: Array<{ title: string; decisionTopic?: string; status?: string }>;
  signal: AbortSignal;
  onDelta: (text: string) => void;
}): Promise<void> {
  const res = await fetch('/api/future-mirror/chat/stream', {
    method: 'POST',
    credentials: 'include',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      messages: params.messages,
      priorDecisionSummaries: params.priorDecisionSummaries,
    }),
    signal: params.signal,
  });

  if (!res.ok) {
    let msg = `Future Mirror request failed (${res.status}).`;
    try {
      const json = (await res.json()) as { error?: string };
      if (json?.error) msg = json.error;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }

  if (!res.body) {
    throw new Error('Streaming response body is unavailable.');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  const processBlock = (rawBlock: string) => {
    const lines = rawBlock.split('\n');
    let eventName = 'message';
    let dataStr = '';
    for (const line of lines) {
      if (line.startsWith(':')) continue;
      if (line.startsWith('event:')) eventName = line.slice(6).trim();
      else if (line.startsWith('data:')) dataStr += line.slice(5).trim();
    }
    if (!dataStr) return;
    let payload: unknown;
    try {
      payload = JSON.parse(dataStr);
    } catch {
      return;
    }
    if (eventName === 'delta') {
      const text = (payload as { text?: string })?.text;
      if (text) params.onDelta(text);
    } else if (eventName === 'error') {
      const message = (payload as { message?: string })?.message || 'Future Mirror streaming failed.';
      throw new Error(message);
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let separatorIdx = buffer.indexOf('\n\n');
    while (separatorIdx !== -1) {
      const block = buffer.slice(0, separatorIdx).trim();
      buffer = buffer.slice(separatorIdx + 2);
      if (block) processBlock(block);
      separatorIdx = buffer.indexOf('\n\n');
    }
  }
  if (buffer.trim()) {
    processBlock(buffer.trim());
  }
}

export async function generateFutureScenariosApi(params: {
  decisionTopic: string;
  messages?: FutureMirrorMessage[];
  signal?: AbortSignal;
}): Promise<{ decisionTopic: string; scenarios: FutureScenario[] }> {
  const res = await fetch('/api/future-mirror/scenarios', {
    method: 'POST',
    credentials: 'include',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      decisionTopic: params.decisionTopic,
      messages: params.messages,
    }),
    signal: params.signal,
  });
  return parseJsonOrThrow<{ decisionTopic: string; scenarios: FutureScenario[] }>(res);
}

export async function generateFutureActionPlanApi(params: {
  decisionTopic: string;
  scenario: FutureScenario;
  scenarioKind: FutureScenarioKind;
  messages?: FutureMirrorMessage[];
  signal?: AbortSignal;
}): Promise<FutureActionPlan> {
  const res = await fetch('/api/future-mirror/action-plan', {
    method: 'POST',
    credentials: 'include',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      decisionTopic: params.decisionTopic,
      scenario: params.scenario,
      scenarioKind: params.scenarioKind,
      messages: params.messages,
    }),
    signal: params.signal,
  });
  const data = await parseJsonOrThrow<{ actionPlan: FutureActionPlan }>(res);
  return data.actionPlan;
}

export async function generateFutureRecommendationApi(params: {
  decisionTopic: string;
  selectedScenario?: FutureScenario;
  actionPlan?: FutureActionPlan;
  progressPercent: number;
  trackerStatus: string;
  progressEntries: FutureProgressEntry[];
}): Promise<string> {
  const res = await fetch('/api/future-mirror/recommendation', {
    method: 'POST',
    credentials: 'include',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(params),
  });
  const data = await parseJsonOrThrow<{ recommendation: string }>(res);
  return data.recommendation;
}

import type {
  AppLanguage,
  AppPreferences,
  Attachment,
  ChatMessage,
  CitationSource,
  Conversation,
  HealthCapabilities,
  MemoryCategory,
  MemoryItem,
  ReasoningMode,
  ResponseStyle,
  ThemeMode,
  UserProfile,
  VoiceSettings,
  WebPageDigest,
} from '../types.ts';

// Keep optional bearer token strictly in JS memory (never in localStorage)
let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
}

export function authHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'SV-AI',
    ...extra,
  };
  if (inMemoryToken) {
    headers.Authorization = `Bearer ${inMemoryToken}`;
  }
  return headers;
}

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

export async function fetchHealth(): Promise<HealthCapabilities> {
  const res = await fetch('/api/health', { credentials: 'include' });
  return parseJsonOrThrow<HealthCapabilities>(res);
}

// Auth
export async function fetchCurrentUser(): Promise<UserProfile | null> {
  const res = await fetch('/api/auth/me', {
    credentials: 'include',
    headers: authHeaders(),
  });
  const data = await parseJsonOrThrow<{ user: UserProfile | null }>(res);
  return data.user;
}

export async function signupUser(payload: {
  name: string;
  email: string;
  password: string;
}): Promise<UserProfile> {
  const res = await fetch('/api/auth/signup', {
    method: 'POST',
    credentials: 'include',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await parseJsonOrThrow<{ user: UserProfile; token?: string }>(res);
  if (data.token) setAuthToken(data.token);
  return data.user;
}

export async function loginUser(payload: {
  email: string;
  password: string;
}): Promise<UserProfile> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    credentials: 'include',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await parseJsonOrThrow<{ user: UserProfile; token?: string }>(res);
  if (data.token) setAuthToken(data.token);
  return data.user;
}

export async function logoutUser(): Promise<void> {
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
      headers: authHeaders(),
    });
  } finally {
    setAuthToken(null);
  }
}

export async function logoutAllDevicesApi(): Promise<void> {
  try {
    await fetch('/api/auth/logout-all', {
      method: 'POST',
      credentials: 'include',
      headers: authHeaders(),
    });
  } finally {
    setAuthToken(null);
  }
}

export async function updateProfileApi(updates: {
  name?: string;
  bio?: string;
  theme?: ThemeMode;
  voiceSettings?: Partial<VoiceSettings>;
  preferences?: Partial<AppPreferences>;
}): Promise<UserProfile> {
  const res = await fetch('/api/auth/profile', {
    method: 'PATCH',
    credentials: 'include',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(updates),
  });
  const data = await parseJsonOrThrow<{ user: UserProfile }>(res);
  return data.user;
}

export async function changePasswordApi(payload: {
  currentPassword: string;
  newPassword: string;
}): Promise<void> {
  const res = await fetch('/api/auth/password-change', {
    method: 'POST',
    credentials: 'include',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await parseJsonOrThrow<{ ok: boolean; token?: string }>(res);
  if (data.token) setAuthToken(data.token);
}

export async function requestPasswordResetApi(email: string): Promise<void> {
  const res = await fetch('/api/auth/password-reset/request', {
    method: 'POST',
    credentials: 'include',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ email }),
  });
  await parseJsonOrThrow<{ ok?: boolean }>(res);
}

// Conversations (Authenticated Server Sync)
export async function listServerConversations(): Promise<Conversation[]> {
  const res = await fetch('/api/conversations', {
    credentials: 'include',
    headers: authHeaders(),
  });
  const data = await parseJsonOrThrow<{ conversations: Conversation[] }>(res);
  return data.conversations;
}

export async function saveServerConversation(conv: Conversation): Promise<Conversation> {
  const res = await fetch('/api/conversations', {
    method: 'POST',
    credentials: 'include',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(conv),
  });
  const data = await parseJsonOrThrow<{ conversation: Conversation }>(res);
  return data.conversation;
}

export async function patchServerConversation(
  id: string,
  updates: { title?: string; pinned?: boolean; messages?: ChatMessage[] }
): Promise<Conversation> {
  const res = await fetch(`/api/conversations/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(updates),
  });
  const data = await parseJsonOrThrow<{ conversation: Conversation }>(res);
  return data.conversation;
}

export async function deleteServerConversation(id: string): Promise<void> {
  const res = await fetch(`/api/conversations/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: authHeaders(),
  });
  await parseJsonOrThrow<{ ok: boolean }>(res);
}

export async function clearServerConversations(): Promise<void> {
  const res = await fetch('/api/conversations', {
    method: 'DELETE',
    credentials: 'include',
    headers: authHeaders(),
  });
  await parseJsonOrThrow<{ ok: boolean }>(res);
}

// Cross-conversation Memory (Authenticated Server Sync)
export async function listServerMemories(): Promise<MemoryItem[]> {
  const res = await fetch('/api/memories', {
    credentials: 'include',
    headers: authHeaders(),
  });
  const data = await parseJsonOrThrow<{ memories: MemoryItem[] }>(res);
  return data.memories;
}

export async function addServerMemory(content: string, category: MemoryCategory): Promise<MemoryItem> {
  const res = await fetch('/api/memories', {
    method: 'POST',
    credentials: 'include',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ content, category }),
  });
  const data = await parseJsonOrThrow<{ memory: MemoryItem }>(res);
  return data.memory;
}

export async function deleteServerMemory(id: string): Promise<void> {
  const res = await fetch(`/api/memories/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: authHeaders(),
  });
  await parseJsonOrThrow<{ ok: boolean }>(res);
}

export async function clearServerMemories(): Promise<void> {
  const res = await fetch('/api/memories', {
    method: 'DELETE',
    credentials: 'include',
    headers: authHeaders(),
  });
  await parseJsonOrThrow<{ ok: boolean }>(res);
}

// Live Public Web Page Research
export async function fetchWebPagesApi(urls: string[]): Promise<{
  pages: WebPageDigest[];
  errors: Array<{ url: string; error: string }>;
}> {
  const res = await fetch('/api/web/fetch', {
    method: 'POST',
    credentials: 'include',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ urls }),
  });
  return parseJsonOrThrow<{
    pages: WebPageDigest[];
    errors: Array<{ url: string; error: string }>;
  }>(res);
}

// Real file upload & processing
export async function uploadAndProcessFile(file: File): Promise<Attachment> {
  const form = new FormData();
  form.append('file', file);
  const res = await fetch('/api/files/process', {
    method: 'POST',
    credentials: 'include',
    headers: authHeaders(),
    body: form,
  });
  const data = await parseJsonOrThrow<{ attachment: Attachment }>(res);
  return data.attachment;
}

// Auto title
export async function generateTitleApi(prompt: string): Promise<string> {
  try {
    const res = await fetch('/api/chat/title', {
      method: 'POST',
      credentials: 'include',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ prompt }),
    });
    const data = await parseJsonOrThrow<{ title: string }>(res);
    return data.title;
  } catch {
    return prompt.trim().replace(/\s+/g, ' ').slice(0, 48) || 'New Chat';
  }
}

// Real SSE Chat Stream
export async function streamChatApi(params: {
  messages: ChatMessage[];
  webSearch: boolean;
  reasoningMode: ReasoningMode;
  memories?: MemoryItem[];
  webPages?: WebPageDigest[];
  memoryEnabled?: boolean;
  language?: AppLanguage;
  responseStyle?: ResponseStyle;
  customInstructions?: string;
  signal: AbortSignal;
  onDelta: (text: string) => void;
  onSources: (sources: CitationSource[]) => void;
}): Promise<void> {
  const res = await fetch('/api/chat/stream', {
    method: 'POST',
    credentials: 'include',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      messages: params.messages,
      webSearch: params.webSearch,
      reasoningMode: params.reasoningMode,
      memories: params.memories,
      webPages: params.webPages,
      memoryEnabled: params.memoryEnabled,
      language: params.language,
      responseStyle: params.responseStyle,
      customInstructions: params.customInstructions,
    }),
    signal: params.signal,
  });

  if (!res.ok) {
    let msg = `Chat request failed (${res.status}).`;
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
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataStr += line.slice(5).trim();
      }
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
    } else if (eventName === 'sources') {
      const sources = (payload as { sources?: CitationSource[] })?.sources;
      if (Array.isArray(sources)) params.onSources(sources);
    } else if (eventName === 'error') {
      const message = (payload as { message?: string })?.message || 'AI streaming failed.';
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

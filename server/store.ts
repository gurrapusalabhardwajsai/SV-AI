import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  AppPreferences,
  Conversation,
  FutureMirrorConversation,
  MemoryCategory,
  MemoryItem,
  ThemeMode,
  UserProfile,
  VoiceSettings,
} from '../src/types.ts';
import { DEFAULT_APP_PREFERENCES, DEFAULT_VOICE_SETTINGS } from '../src/types.ts';

export interface StoredUser {
  id: string;
  email: string;
  name: string;
  bio: string;
  passwordHash: string;
  passwordSalt: string;
  theme: ThemeMode;
  voiceSettings: VoiceSettings;
  preferences?: AppPreferences;
  createdAt: string;
  updatedAt: string;
}

interface StoredSession {
  id: string;
  tokenHash: string;
  userId: string;
  expiresAt: string;
  createdAt: string;
}

interface StoredResetToken {
  id: string;
  tokenHash: string;
  userId: string;
  expiresAt: string;
  used: boolean;
  createdAt: string;
}

interface StoredConversation extends Conversation {
  userId: string;
}

interface StoredMemory extends MemoryItem {
  userId: string;
}

interface StoredFutureMirrorConversation extends FutureMirrorConversation {
  userId: string;
}

interface StoreData {
  users: StoredUser[];
  sessions: StoredSession[];
  resetTokens: StoredResetToken[];
  conversations: StoredConversation[];
  memories: StoredMemory[];
  futureMirrorConversations: StoredFutureMirrorConversation[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'sv-ai-store.json');
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 14; // 14 days
const RESET_TOKEN_TTL_MS = 1000 * 60 * 30; // 30 minutes

const EMPTY_STORE: StoreData = {
  users: [],
  sessions: [],
  resetTokens: [],
  conversations: [],
  memories: [],
  futureMirrorConversations: [],
};

let cache: StoreData | null = null;
let writeQueue: Promise<void> = Promise.resolve();

function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export async function hashPassword(password: string, existingSalt?: string): Promise<{ hash: string; salt: string }> {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  return { hash: derived.toString('hex'), salt };
}

export async function verifyPassword(password: string, hash: string, salt: string): Promise<boolean> {
  const { hash: candidate } = await hashPassword(password, salt);
  const a = Buffer.from(candidate, 'hex');
  const b = Buffer.from(hash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function sanitizeUser(user: StoredUser): UserProfile {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    bio: user.bio,
    theme: user.theme,
    voiceSettings: user.voiceSettings || DEFAULT_VOICE_SETTINGS,
    preferences: { ...DEFAULT_APP_PREFERENCES, ...(user.preferences || {}) },
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

async function ensureLoaded(): Promise<StoreData> {
  if (cache) return cache;
  try {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const raw = await fs.readFile(STORE_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<StoreData>;
    cache = {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      resetTokens: Array.isArray(parsed.resetTokens) ? parsed.resetTokens : [],
      conversations: Array.isArray(parsed.conversations) ? parsed.conversations : [],
      memories: Array.isArray(parsed.memories) ? parsed.memories : [],
      futureMirrorConversations: Array.isArray(parsed.futureMirrorConversations)
        ? parsed.futureMirrorConversations
        : [],
    };
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === 'ENOENT') {
      cache = structuredClone(EMPTY_STORE);
    } else {
      console.error('Failed to read SV AI store; starting fresh:', err);
      cache = structuredClone(EMPTY_STORE);
    }
  }
  return cache;
}

function persist(data: StoreData): Promise<void> {
  const next = writeQueue.then(async () => {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const tmpPath = `${STORE_PATH}.${crypto.randomUUID()}.tmp`;
    const serialized = JSON.stringify(data, null, 2);
    await fs.writeFile(tmpPath, serialized, { encoding: 'utf-8', mode: 0o600 });
    await fs.rename(tmpPath, STORE_PATH);
  });
  writeQueue = next.catch((err) => {
    console.error('Store persist error:', err);
  });
  return next;
}

function pruneExpired(data: StoreData): void {
  const now = Date.now();
  data.sessions = data.sessions.filter((s) => new Date(s.expiresAt).getTime() > now);
  data.resetTokens = data.resetTokens.filter((t) => !t.used && new Date(t.expiresAt).getTime() > now);
}

export async function createUser(email: string, name: string, password: string): Promise<StoredUser> {
  const data = await ensureLoaded();
  const normalizedEmail = email.trim().toLowerCase();
  if (data.users.some((u) => u.email === normalizedEmail)) {
    throw new Error('EMAIL_EXISTS');
  }
  const { hash, salt } = await hashPassword(password);
  const now = new Date().toISOString();
  const user: StoredUser = {
    id: crypto.randomUUID(),
    email: normalizedEmail,
    name: name.trim(),
    bio: '',
    passwordHash: hash,
    passwordSalt: salt,
    theme: 'obsidian',
    voiceSettings: { ...DEFAULT_VOICE_SETTINGS },
    preferences: { ...DEFAULT_APP_PREFERENCES },
    createdAt: now,
    updatedAt: now,
  };
  data.users.push(user);
  await persist(data);
  return user;
}

export async function findUserByEmail(email: string): Promise<StoredUser | undefined> {
  const data = await ensureLoaded();
  return data.users.find((u) => u.email === email.trim().toLowerCase());
}

export async function findUserById(userId: string): Promise<StoredUser | undefined> {
  const data = await ensureLoaded();
  return data.users.find((u) => u.id === userId);
}

export async function updateUserProfile(
  userId: string,
  updates: Partial<{
    name: string;
    bio: string;
    theme: ThemeMode;
    voiceSettings: Partial<VoiceSettings>;
    preferences: Partial<AppPreferences>;
  }>
): Promise<StoredUser | null> {
  const data = await ensureLoaded();
  const user = data.users.find((u) => u.id === userId);
  if (!user) return null;
  if (typeof updates.name === 'string') user.name = updates.name.trim();
  if (typeof updates.bio === 'string') user.bio = updates.bio.trim();
  if (updates.theme) user.theme = updates.theme;
  if (updates.voiceSettings) {
    user.voiceSettings = {
      ...DEFAULT_VOICE_SETTINGS,
      ...user.voiceSettings,
      ...updates.voiceSettings,
    };
  }
  if (updates.preferences) {
    user.preferences = {
      ...DEFAULT_APP_PREFERENCES,
      ...(user.preferences || {}),
      ...updates.preferences,
    };
  }
  user.updatedAt = new Date().toISOString();
  await persist(data);
  return user;
}

export async function updateUserPassword(userId: string, newPassword: string): Promise<boolean> {
  const data = await ensureLoaded();
  const user = data.users.find((u) => u.id === userId);
  if (!user) return false;
  const { hash, salt } = await hashPassword(newPassword);
  user.passwordHash = hash;
  user.passwordSalt = salt;
  user.updatedAt = new Date().toISOString();
  // Invalidate older sessions on password change
  data.sessions = data.sessions.filter((s) => s.userId !== userId);
  await persist(data);
  return true;
}

export async function createSession(userId: string): Promise<{ rawToken: string; expiresAt: string }> {
  const data = await ensureLoaded();
  pruneExpired(data);
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS).toISOString();
  data.sessions.push({
    id: crypto.randomUUID(),
    tokenHash: hashToken(rawToken),
    userId,
    expiresAt,
    createdAt: now.toISOString(),
  });
  await persist(data);
  return { rawToken, expiresAt };
}

export async function findSessionUser(rawToken: string): Promise<StoredUser | null> {
  if (!rawToken) return null;
  const data = await ensureLoaded();
  const tokenHash = hashToken(rawToken);
  const now = Date.now();
  const session = data.sessions.find(
    (s) => s.tokenHash === tokenHash && new Date(s.expiresAt).getTime() > now
  );
  if (!session) return null;
  return data.users.find((u) => u.id === session.userId) ?? null;
}

export async function deleteSession(rawToken: string): Promise<void> {
  if (!rawToken) return;
  const data = await ensureLoaded();
  const tokenHash = hashToken(rawToken);
  data.sessions = data.sessions.filter((s) => s.tokenHash !== tokenHash);
  await persist(data);
}

export async function deleteAllUserSessions(userId: string): Promise<number> {
  const data = await ensureLoaded();
  const before = data.sessions.length;
  data.sessions = data.sessions.filter((s) => s.userId !== userId);
  const removed = before - data.sessions.length;
  await persist(data);
  return removed;
}

export async function createPasswordResetToken(email: string): Promise<{ expiresAt: string; created: boolean }> {
  const data = await ensureLoaded();
  pruneExpired(data);
  const user = data.users.find((u) => u.email === email.trim().toLowerCase());
  const now = new Date();
  const expiresAt = new Date(now.getTime() + RESET_TOKEN_TTL_MS).toISOString();
  if (!user) {
    return { expiresAt, created: false };
  }
  const rawToken = crypto.randomBytes(24).toString('base64url');
  data.resetTokens.push({
    id: crypto.randomUUID(),
    tokenHash: hashToken(rawToken),
    userId: user.id,
    expiresAt,
    used: false,
    createdAt: now.toISOString(),
  });
  await persist(data);
  return { expiresAt, created: true };
}

export async function consumePasswordResetToken(rawToken: string, newPassword: string): Promise<boolean> {
  const data = await ensureLoaded();
  const tokenHash = hashToken(rawToken);
  const now = Date.now();
  const record = data.resetTokens.find(
    (t) => t.tokenHash === tokenHash && !t.used && new Date(t.expiresAt).getTime() > now
  );
  if (!record) return false;
  record.used = true;
  const user = data.users.find((u) => u.id === record.userId);
  if (!user) return false;
  const { hash, salt } = await hashPassword(newPassword);
  user.passwordHash = hash;
  user.passwordSalt = salt;
  user.updatedAt = new Date().toISOString();
  data.sessions = data.sessions.filter((s) => s.userId !== user.id);
  await persist(data);
  return true;
}

function stripUserId(conv: StoredConversation): Conversation {
  const { userId: _userId, ...rest } = conv;
  return rest;
}

export async function listUserConversations(userId: string): Promise<Conversation[]> {
  const data = await ensureLoaded();
  return data.conversations
    .filter((c) => c.userId === userId)
    .sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    })
    .map(stripUserId);
}

export async function getUserConversation(userId: string, convId: string): Promise<Conversation | null> {
  const data = await ensureLoaded();
  const found = data.conversations.find((c) => c.id === convId && c.userId === userId);
  return found ? stripUserId(found) : null;
}

export async function upsertUserConversation(userId: string, conv: Conversation): Promise<Conversation> {
  const data = await ensureLoaded();
  const idx = data.conversations.findIndex((c) => c.id === conv.id);
  if (idx >= 0) {
    if (data.conversations[idx].userId !== userId) {
      throw new Error('FORBIDDEN');
    }
    data.conversations[idx] = {
      ...conv,
      userId,
      updatedAt: conv.updatedAt || new Date().toISOString(),
    };
  } else {
    data.conversations.push({
      ...conv,
      userId,
      createdAt: conv.createdAt || new Date().toISOString(),
      updatedAt: conv.updatedAt || new Date().toISOString(),
    });
  }
  await persist(data);
  const updated = data.conversations.find((c) => c.id === conv.id && c.userId === userId)!;
  return stripUserId(updated);
}

export async function deleteUserConversation(userId: string, convId: string): Promise<boolean> {
  const data = await ensureLoaded();
  const before = data.conversations.length;
  data.conversations = data.conversations.filter((c) => !(c.id === convId && c.userId === userId));
  if (data.conversations.length === before) return false;
  await persist(data);
  return true;
}

export async function clearUserConversations(userId: string): Promise<number> {
  const data = await ensureLoaded();
  const before = data.conversations.length;
  data.conversations = data.conversations.filter((c) => c.userId !== userId);
  const removed = before - data.conversations.length;
  await persist(data);
  return removed;
}

function stripMemoryUserId(mem: StoredMemory): MemoryItem {
  const { userId: _userId, ...rest } = mem;
  return rest;
}

export async function listUserMemories(userId: string): Promise<MemoryItem[]> {
  const data = await ensureLoaded();
  return data.memories
    .filter((m) => m.userId === userId)
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .map(stripMemoryUserId);
}

export async function addUserMemory(
  userId: string,
  content: string,
  category: MemoryCategory
): Promise<MemoryItem> {
  const data = await ensureLoaded();
  const now = new Date().toISOString();
  const item: StoredMemory = {
    id: crypto.randomUUID(),
    userId,
    content: content.trim().slice(0, 600),
    category,
    createdAt: now,
    updatedAt: now,
  };
  data.memories.unshift(item);
  // Cap per-user saved memories at 100 items
  const userItems = data.memories.filter((m) => m.userId === userId);
  if (userItems.length > 100) {
    const oldestId = userItems[userItems.length - 1].id;
    data.memories = data.memories.filter((m) => m.id !== oldestId);
  }
  await persist(data);
  return stripMemoryUserId(item);
}

export async function deleteUserMemory(userId: string, memoryId: string): Promise<boolean> {
  const data = await ensureLoaded();
  const before = data.memories.length;
  data.memories = data.memories.filter((m) => !(m.id === memoryId && m.userId === userId));
  if (data.memories.length === before) return false;
  await persist(data);
  return true;
}

export async function clearUserMemories(userId: string): Promise<number> {
  const data = await ensureLoaded();
  const before = data.memories.length;
  data.memories = data.memories.filter((m) => m.userId !== userId);
  const removed = before - data.memories.length;
  await persist(data);
  return removed;
}

// ---- Owner-Scoped SV Future Mirror Conversations ----
function stripFutureUserId(conv: StoredFutureMirrorConversation): FutureMirrorConversation {
  const { userId: _userId, ...rest } = conv;
  return rest;
}

export async function listUserFutureConversations(userId: string): Promise<FutureMirrorConversation[]> {
  const data = await ensureLoaded();
  return data.futureMirrorConversations
    .filter((c) => c.userId === userId)
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .map(stripFutureUserId);
}

export async function getUserFutureConversation(
  userId: string,
  convId: string
): Promise<FutureMirrorConversation | null> {
  const data = await ensureLoaded();
  const found = data.futureMirrorConversations.find((c) => c.id === convId && c.userId === userId);
  return found ? stripFutureUserId(found) : null;
}

export async function upsertUserFutureConversation(
  userId: string,
  conv: FutureMirrorConversation
): Promise<FutureMirrorConversation> {
  const data = await ensureLoaded();
  const idx = data.futureMirrorConversations.findIndex((c) => c.id === conv.id);
  const now = new Date().toISOString();
  if (idx >= 0) {
    if (data.futureMirrorConversations[idx].userId !== userId) {
      throw new Error('FORBIDDEN');
    }
    data.futureMirrorConversations[idx] = {
      ...conv,
      userId,
      updatedAt: conv.updatedAt || now,
    };
  } else {
    data.futureMirrorConversations.push({
      ...conv,
      userId,
      createdAt: conv.createdAt || now,
      updatedAt: conv.updatedAt || now,
    });
  }
  await persist(data);
  const updated = data.futureMirrorConversations.find((c) => c.id === conv.id && c.userId === userId)!;
  return stripFutureUserId(updated);
}

export async function deleteUserFutureConversation(userId: string, convId: string): Promise<boolean> {
  const data = await ensureLoaded();
  const before = data.futureMirrorConversations.length;
  data.futureMirrorConversations = data.futureMirrorConversations.filter(
    (c) => !(c.id === convId && c.userId === userId)
  );
  if (data.futureMirrorConversations.length === before) return false;
  await persist(data);
  return true;
}

export async function clearUserFutureConversations(userId: string): Promise<number> {
  const data = await ensureLoaded();
  const before = data.futureMirrorConversations.length;
  data.futureMirrorConversations = data.futureMirrorConversations.filter((c) => c.userId !== userId);
  const removed = before - data.futureMirrorConversations.length;
  await persist(data);
  return removed;
}


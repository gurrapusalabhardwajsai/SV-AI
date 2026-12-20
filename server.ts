import 'dotenv/config';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { z } from 'zod';
import {
  addUserMemory,
  clearUserConversations,
  clearUserMemories,
  consumePasswordResetToken,
  createSession,
  createUser,
  deleteAllUserSessions,
  deleteSession,
  deleteUserConversation,
  deleteUserFutureConversation,
  deleteUserMemory,
  findSessionUser,
  findUserByEmail,
  getUserConversation,
  getUserFutureConversation,
  listUserConversations,
  listUserFutureConversations,
  listUserMemories,
  sanitizeUser,
  updateUserPassword,
  updateUserProfile,
  upsertUserConversation,
  upsertUserFutureConversation,
  verifyPassword,
  type StoredUser,
} from './server/store.ts';
import { FileProcessingError, MAX_UPLOAD_BYTES, processUploadedFile } from './server/fileProcessor.ts';
import { fetchPublicWebPage } from './server/webFetcher.ts';
import {
  formatGeminiErrorMessage,
  generateConversationTitle,
  isGeminiConfigured,
  streamChatInteraction,
} from './server/gemini.ts';
import {
  generateFutureActionPlan,
  generateFutureScenarios,
  generateTrackerRecommendation,
  streamFutureMirrorChat,
} from './server/futureMirror.ts';
import type {
  ChatMessage,
  Conversation,
  FutureActionPlan,
  FutureMirrorConversation,
  FutureMirrorMessage,
  FutureProgressEntry,
  FutureScenario,
  MemoryItem,
  WebPageDigest,
} from './src/types.ts';

const PORT = Number(process.env.PORT || 3000);
const SESSION_COOKIE_NAME = 'sv_ai_session';
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 14;

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.use(express.json({ limit: '25mb' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_UPLOAD_BYTES,
    files: 1,
  },
});

interface AuthedRequest extends Request {
  authUser?: StoredUser | null;
  authToken?: string | null;
  authViaCookie?: boolean;
}

function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function extractAuthToken(req: Request): { token: string | null; viaCookie: boolean } {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return { token: bearer, viaCookie: false };
  }
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken) return { token: cookieToken, viaCookie: true };
  return { token: null, viaCookie: false };
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${SESSION_MAX_AGE_SECONDS}`,
    'HttpOnly',
    isHttps ? 'Secure' : '',
    isHttps ? 'SameSite=None' : 'SameSite=Lax',
    isHttps ? 'Partitioned' : '',
  ]
    .filter(Boolean)
    .join('; ');
  res.setHeader('Set-Cookie', attrs);
}

function clearSessionCookie(req: Request, res: Response): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const attrs = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'Max-Age=0',
    'HttpOnly',
    isHttps ? 'Secure' : '',
    isHttps ? 'SameSite=None' : 'SameSite=Lax',
    isHttps ? 'Partitioned' : '',
  ]
    .filter(Boolean)
    .join('; ');
  res.setHeader('Set-Cookie', attrs);
}

function verifyCsrfIfCookieMutating(req: AuthedRequest, res: Response): boolean {
  if (!req.authViaCookie) return true;
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return true;

  const customHeader = req.headers['x-requested-with'];
  if (typeof customHeader === 'string' && customHeader.toLowerCase() === 'sv-ai') {
    return true;
  }

  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host;
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host.split(',')[0].trim()) {
        return true;
      }
    } catch {
      // fall through to reject
    }
  }

  res.status(403).json({ error: 'Cross-origin request blocked.' });
  return false;
}

app.use(async (req: AuthedRequest, _res: Response, next: NextFunction) => {
  try {
    const { token, viaCookie } = extractAuthToken(req);
    req.authToken = token;
    req.authViaCookie = viaCookie;
    req.authUser = token ? await findSessionUser(token) : null;
  } catch {
    req.authUser = null;
  }
  next();
});

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.authUser) {
    res.status(401).json({ error: 'Please sign in to access your saved account data.' });
    return;
  }
  if (!verifyCsrfIfCookieMutating(req, res)) return;
  next();
}

function isValidHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

// Lightweight per-IP sliding-window rate limiter (no external dependency)
function createRateLimiter(options: { windowMs: number; max: number; message: string }) {
  const buckets = new Map<string, number[]>();
  const cleanupInterval = setInterval(() => {
    const cutoff = Date.now() - options.windowMs;
    for (const [key, timestamps] of buckets) {
      const fresh = timestamps.filter((t) => t > cutoff);
      if (fresh.length === 0) buckets.delete(key);
      else buckets.set(key, fresh);
    }
  }, Math.max(options.windowMs, 60_000));
  cleanupInterval.unref?.();

  return (req: Request, res: Response, next: NextFunction): void => {
    const ip =
      (typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0].trim()
        : '') ||
      req.ip ||
      req.socket.remoteAddress ||
      'unknown';
    const now = Date.now();
    const cutoff = now - options.windowMs;
    const recent = (buckets.get(ip) || []).filter((t) => t > cutoff);
    if (recent.length >= options.max) {
      const retryAfterSec = Math.max(1, Math.ceil((recent[0] + options.windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({ error: options.message });
      return;
    }
    recent.push(now);
    buckets.set(ip, recent);
    next();
  };
}

const authRateLimit = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: 'Too many authentication attempts. Please wait a few minutes and try again.',
});

const aiRateLimit = createRateLimiter({
  windowMs: 60 * 1000,
  max: 40,
  message: 'Rate limit reached. Please pause briefly before sending more requests.',
});

// Validation Schemas
const signupSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(80),
  email: z.string().trim().email('Enter a valid email address.').max(160),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
});

const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.').max(160),
  password: z.string().min(1, 'Enter your password.').max(128),
});

const profileUpdateSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  bio: z.string().trim().max(280).optional(),
  theme: z.enum(['obsidian', 'royal', 'ivory']).optional(),
  voiceSettings: z
    .object({
      autoSpeak: z.boolean().optional(),
      voiceURI: z.string().max(240).optional(),
      rate: z.number().min(0.5).max(2).optional(),
      pitch: z.number().min(0.5).max(2).optional(),
      recognitionLang: z.string().max(32).optional(),
    })
    .optional(),
  preferences: z
    .object({
      language: z.enum(['en', 'te', 'hi', 'ta', 'kn', 'es', 'fr']).optional(),
      responseStyle: z.enum(['balanced', 'concise', 'detailed', 'tutor', 'professional']).optional(),
      customInstructions: z.string().max(600).optional(),
      memoryEnabled: z.boolean().optional(),
      enterToSend: z.boolean().optional(),
      showTimestamps: z.boolean().optional(),
      chatWidth: z.enum(['compact', 'comfortable', 'wide']).optional(),
      notificationsEnabled: z.boolean().optional(),
      soundOnComplete: z.boolean().optional(),
      browserNotifications: z.boolean().optional(),
      fontSize: z.enum(['small', 'normal', 'large']).optional(),
      highContrast: z.boolean().optional(),
      reduceMotion: z.boolean().optional(),
    })
    .optional(),
});

const passwordChangeSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(8, 'New password must be at least 8 characters.').max(128),
});

const resetRequestSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.').max(160),
});

const resetConfirmSchema = z.object({
  token: z.string().trim().min(10).max(200),
  newPassword: z.string().min(8, 'Password must be at least 8 characters.').max(128),
});

const attachmentSchema = z.object({
  id: z.string().max(120),
  name: z.string().max(200),
  mimeType: z.string().max(160),
  size: z.number().min(0).max(MAX_UPLOAD_BYTES + 1024),
  kind: z.enum(['image', 'pdf', 'text']),
  dataBase64: z.string().max(22_000_000).optional(),
  extractedText: z.string().max(200_000).optional(),
  pageCountHint: z.string().max(80).optional(),
  truncated: z.boolean().optional(),
});

const citationSchema = z.object({
  title: z.string().max(300).optional(),
  url: z.string().max(2000).refine(isValidHttpUrl, 'Invalid URL'),
});

const memoryItemSchema = z.object({
  id: z.string().max(120),
  content: z.string().trim().min(1).max(600),
  category: z.enum(['preference', 'fact', 'goal', 'study', 'work']),
  createdAt: z.string().max(80),
  updatedAt: z.string().max(80),
});

const webDigestSchema = z.object({
  url: z.string().max(2000).refine(isValidHttpUrl, 'Invalid URL'),
  title: z.string().max(200),
  excerpt: z.string().max(400),
  text: z.string().max(30_000),
  fetchedAt: z.string().max(80),
  truncated: z.boolean().optional(),
});

const messageSchema = z.object({
  id: z.string().max(120),
  role: z.enum(['user', 'assistant']),
  content: z.string().max(250_000),
  createdAt: z.string().max(80),
  attachments: z.array(attachmentSchema).max(6).optional(),
  sources: z.array(citationSchema).max(40).optional(),
  usedWebSearch: z.boolean().optional(),
  reasoningMode: z.enum(['fast', 'balanced', 'deep', 'forecast']).optional(),
  error: z.string().max(1000).optional(),
});

const conversationSchema = z.object({
  id: z.string().min(1).max(120),
  title: z.string().trim().min(1).max(120),
  pinned: z.boolean().optional(),
  createdAt: z.string().max(80),
  updatedAt: z.string().max(80),
  messages: z.array(messageSchema).max(400),
});

// ---- Health & Capabilities ----
app.get('/api/health', (_req, res) => {
  res.json({
    geminiConfigured: isGeminiConfigured(),
    webSearchAvailable: isGeminiConfigured(),
    webFetchAvailable: true,
    emailResetConfigured: false,
    workspaceConfigured: true,
    maxUploadBytes: MAX_UPLOAD_BYTES,
  });
});

// ---- Auth Endpoints ----
app.post('/api/auth/signup', authRateLimit, async (req, res) => {
  const parsed = signupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid sign-up details.' });
    return;
  }
  try {
    const user = await createUser(parsed.data.email, parsed.data.name, parsed.data.password);
    const { rawToken } = await createSession(user.id);
    setSessionCookie(req, res, rawToken);
    res.status(201).json({ user: sanitizeUser(user), token: rawToken });
  } catch (err) {
    if ((err as Error).message === 'EMAIL_EXISTS') {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    console.error('Signup error:', err);
    res.status(500).json({ error: 'Unable to create account right now.' });
  }
});

app.post('/api/auth/login', authRateLimit, async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid login details.' });
    return;
  }
  try {
    const user = await findUserByEmail(parsed.data.email);
    if (!user) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    const valid = await verifyPassword(parsed.data.password, user.passwordHash, user.passwordSalt);
    if (!valid) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    const { rawToken } = await createSession(user.id);
    setSessionCookie(req, res, rawToken);
    res.json({ user: sanitizeUser(user), token: rawToken });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Unable to sign in right now.' });
  }
});

app.post('/api/auth/logout', async (req: AuthedRequest, res) => {
  if (req.authToken) {
    await deleteSession(req.authToken);
  }
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

app.post('/api/auth/logout-all', requireAuth, async (req: AuthedRequest, res) => {
  const removed = await deleteAllUserSessions(req.authUser!.id);
  clearSessionCookie(req, res);
  res.json({ ok: true, removed });
});

app.get('/api/auth/me', (req: AuthedRequest, res) => {
  if (!req.authUser) {
    res.json({ user: null });
    return;
  }
  res.json({ user: sanitizeUser(req.authUser) });
});

app.patch('/api/auth/profile', requireAuth, async (req: AuthedRequest, res) => {
  const parsed = profileUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid profile update.' });
    return;
  }
  const updated = await updateUserProfile(req.authUser!.id, parsed.data);
  if (!updated) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }
  res.json({ user: sanitizeUser(updated) });
});

app.post('/api/auth/password-change', requireAuth, async (req: AuthedRequest, res) => {
  const parsed = passwordChangeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid password input.' });
    return;
  }
  const valid = await verifyPassword(
    parsed.data.currentPassword,
    req.authUser!.passwordHash,
    req.authUser!.passwordSalt
  );
  if (!valid) {
    res.status(401).json({ error: 'Current password is incorrect.' });
    return;
  }
  await updateUserPassword(req.authUser!.id, parsed.data.newPassword);
  const { rawToken } = await createSession(req.authUser!.id);
  setSessionCookie(req, res, rawToken);
  res.json({ ok: true, token: rawToken });
});

app.post('/api/auth/password-reset/request', authRateLimit, async (req, res) => {
  const parsed = resetRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Enter a valid email address.' });
    return;
  }
  res.status(503).json({
    error:
      'Password reset emails are not active yet because no external email (SMTP) provider is configured in this workspace. To change your password, sign in and open Settings > Security.',
  });
});

app.post('/api/auth/password-reset/confirm', authRateLimit, async (req, res) => {
  const parsed = resetConfirmSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid reset request.' });
    return;
  }
  const ok = await consumePasswordResetToken(parsed.data.token, parsed.data.newPassword);
  if (!ok) {
    res.status(400).json({ error: 'Reset token is invalid or expired.' });
    return;
  }
  res.json({ ok: true });
});

// ---- Owner-Scoped Conversations ----
app.get('/api/conversations', requireAuth, async (req: AuthedRequest, res) => {
  const list = await listUserConversations(req.authUser!.id);
  res.json({ conversations: list });
});

app.get('/api/conversations/:id', requireAuth, async (req: AuthedRequest, res) => {
  const convId = String(req.params.id);
  const found = await getUserConversation(req.authUser!.id, convId);
  if (!found) {
    res.status(404).json({ error: 'Conversation not found.' });
    return;
  }
  res.json({ conversation: found });
});

app.post('/api/conversations', requireAuth, async (req: AuthedRequest, res) => {
  const parsed = conversationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid conversation payload.' });
    return;
  }
  try {
    const saved = await upsertUserConversation(req.authUser!.id, parsed.data as Conversation);
    res.status(201).json({ conversation: saved });
  } catch (err) {
    if ((err as Error).message === 'FORBIDDEN') {
      res.status(403).json({ error: 'Not authorized to modify this conversation.' });
      return;
    }
    res.status(500).json({ error: 'Unable to save conversation.' });
  }
});

app.patch('/api/conversations/:id', requireAuth, async (req: AuthedRequest, res) => {
  const convId = String(req.params.id);
  const existing = await getUserConversation(req.authUser!.id, convId);
  if (!existing) {
    res.status(404).json({ error: 'Conversation not found.' });
    return;
  }
  const patchSchema = z.object({
    title: z.string().trim().min(1).max(120).optional(),
    pinned: z.boolean().optional(),
    messages: z.array(messageSchema).max(400).optional(),
  });
  const parsed = patchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid update.' });
    return;
  }
  const next: Conversation = {
    ...existing,
    ...(parsed.data.title !== undefined ? { title: parsed.data.title } : {}),
    ...(parsed.data.pinned !== undefined ? { pinned: parsed.data.pinned } : {}),
    ...(parsed.data.messages !== undefined ? { messages: parsed.data.messages as ChatMessage[] } : {}),
    updatedAt: new Date().toISOString(),
  };
  const saved = await upsertUserConversation(req.authUser!.id, next);
  res.json({ conversation: saved });
});

app.delete('/api/conversations/:id', requireAuth, async (req: AuthedRequest, res) => {
  const convId = String(req.params.id);
  const removed = await deleteUserConversation(req.authUser!.id, convId);
  if (!removed) {
    res.status(404).json({ error: 'Conversation not found.' });
    return;
  }
  res.json({ ok: true });
});

app.delete('/api/conversations', requireAuth, async (req: AuthedRequest, res) => {
  const removed = await clearUserConversations(req.authUser!.id);
  res.json({ ok: true, removed });
});

// ---- File Upload & Processing ----
app.post('/api/files/process', aiRateLimit, (req: Request, res: Response) => {
  upload.single('file')(req, res, async (multerErr: unknown) => {
    if (multerErr) {
      const code = (multerErr as { code?: string })?.code;
      if (code === 'LIMIT_FILE_SIZE') {
        res.status(413).json({
          error: `File exceeds the ${(MAX_UPLOAD_BYTES / (1024 * 1024)).toFixed(0)} MB maximum upload size.`,
        });
        return;
      }
      res.status(400).json({ error: 'Failed to process uploaded file.' });
      return;
    }

    if (!req.file) {
      res.status(400).json({ error: 'Please select a file to upload.' });
      return;
    }

    try {
      const attachment = await processUploadedFile(req.file);
      res.json({ attachment });
    } catch (err) {
      if (err instanceof FileProcessingError) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      console.error('File processing error:', err);
      res.status(500).json({ error: 'Unable to parse this file.' });
    }
  });
});

// ---- Owner-Scoped Cross-Conversation Memory ----
app.get('/api/memories', requireAuth, async (req: AuthedRequest, res) => {
  const memories = await listUserMemories(req.authUser!.id);
  res.json({ memories });
});

app.post('/api/memories', requireAuth, async (req: AuthedRequest, res) => {
  const schema = z.object({
    content: z.string().trim().min(2, 'Memory note cannot be empty.').max(600),
    category: z.enum(['preference', 'fact', 'goal', 'study', 'work']).default('fact'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid memory note.' });
    return;
  }
  const memory = await addUserMemory(req.authUser!.id, parsed.data.content, parsed.data.category);
  res.status(201).json({ memory });
});

app.delete('/api/memories/:id', requireAuth, async (req: AuthedRequest, res) => {
  const ok = await deleteUserMemory(req.authUser!.id, String(req.params.id));
  if (!ok) {
    res.status(404).json({ error: 'Memory item not found.' });
    return;
  }
  res.json({ ok: true });
});

app.delete('/api/memories', requireAuth, async (req: AuthedRequest, res) => {
  const removed = await clearUserMemories(req.authUser!.id);
  res.json({ ok: true, removed });
});

// ---- Live Public Web Page Research (SSRF-protected) ----
app.post('/api/web/fetch', aiRateLimit, async (req: Request, res: Response) => {
  const schema = z.object({
    urls: z.array(z.string().trim().min(8).max(2000)).min(1).max(4),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide 1 to 4 valid public http/https URLs.' });
    return;
  }

  const results: WebPageDigest[] = [];
  const errors: Array<{ url: string; error: string }> = [];

  for (const url of parsed.data.urls) {
    try {
      const digest = await fetchPublicWebPage(url);
      results.push(digest);
    } catch (err) {
      errors.push({ url, error: (err as Error).message || 'Could not fetch URL.' });
    }
  }

  if (results.length === 0) {
    res.status(422).json({
      error: errors[0]?.error || 'Unable to retrieve readable text from the provided URL(s).',
      errors,
    });
    return;
  }

  res.json({ pages: results, errors });
});

// ---- Streaming AI Chat (SSE) ----
const chatStreamSchema = z.object({
  messages: z.array(messageSchema).min(1).max(60),
  webSearch: z.boolean().optional(),
  reasoningMode: z.enum(['fast', 'balanced', 'deep', 'forecast']).optional(),
  memories: z.array(memoryItemSchema).max(40).optional(),
  webPages: z.array(webDigestSchema).max(4).optional(),
  memoryEnabled: z.boolean().optional(),
  language: z.enum(['en', 'te', 'hi', 'ta', 'kn', 'es', 'fr']).optional(),
  responseStyle: z.enum(['balanced', 'concise', 'detailed', 'tutor', 'professional']).optional(),
  customInstructions: z.string().max(600).optional(),
});

app.post('/api/chat/stream', aiRateLimit, async (req: AuthedRequest, res: Response) => {
  const parsed = chatStreamSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid chat request.' });
    return;
  }

  if (!isGeminiConfigured()) {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.',
    });
    return;
  }

  const shouldUseMemory =
    parsed.data.memoryEnabled !== undefined
      ? parsed.data.memoryEnabled
      : req.authUser?.preferences?.memoryEnabled ?? true;

  // Signed-in users automatically get their private server-stored memories injected when memory is enabled
  const effectiveMemories: MemoryItem[] = shouldUseMemory
    ? req.authUser
      ? await listUserMemories(req.authUser.id)
      : ((parsed.data.memories || []) as MemoryItem[])
    : [];

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();
  res.write(': connected\n\n');

  const abortController = new AbortController();
  const handleClose = () => {
    if (!res.writableEnded) {
      abortController.abort();
    }
  };
  res.on('close', handleClose);

  const sendEvent = (event: string, data: unknown) => {
    if (res.writableEnded) return;
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  try {
    await streamChatInteraction({
      messages: parsed.data.messages as ChatMessage[],
      webSearch: Boolean(parsed.data.webSearch),
      reasoningMode: parsed.data.reasoningMode,
      memories: effectiveMemories,
      webPages: parsed.data.webPages as WebPageDigest[] | undefined,
      language: parsed.data.language ?? req.authUser?.preferences?.language,
      responseStyle: parsed.data.responseStyle ?? req.authUser?.preferences?.responseStyle,
      customInstructions:
        parsed.data.customInstructions ?? req.authUser?.preferences?.customInstructions,
      signal: abortController.signal,
      onText: (delta) => sendEvent('delta', { text: delta }),
      onSources: (sources) => sendEvent('sources', { sources }),
    });
    sendEvent('done', { ok: true });
  } catch (err) {
    if (!abortController.signal.aborted) {
      const formatted = formatGeminiErrorMessage(err);
      sendEvent('error', { message: formatted.message, status: formatted.status });
    }
  } finally {
    res.off('close', handleClose);
    if (!res.writableEnded) {
      res.end();
    }
  }
});

// ---- Auto Conversation Title ----
app.post('/api/chat/title', aiRateLimit, async (req: Request, res: Response) => {
  const schema = z.object({ prompt: z.string().trim().min(1).max(2000) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Prompt required.' });
    return;
  }
  const title = await generateConversationTitle(parsed.data.prompt);
  res.json({ title });
});

// ---- SV Future Mirror Schemas & Routes ----
const futureScenarioSchema = z.object({
  kind: z.enum(['best', 'likely', 'risk']),
  title: z.string().max(160),
  summary: z.string().max(1500),
  outcome: z.string().max(1500),
  opportunities: z.array(z.string().max(500)).max(15),
  benefits: z.array(z.string().max(500)).max(15),
  actionsRequired: z.array(z.string().max(500)).max(15),
  helpfulFactors: z.array(z.string().max(500)).max(15),
  challenges: z.array(z.string().max(500)).max(15),
  warningSigns: z.array(z.string().max(500)).max(15),
  obstacles: z.array(z.string().max(500)).max(15),
  preventionStrategies: z.array(z.string().max(500)).max(15),
  advantages: z.array(z.string().max(500)).max(15),
  disadvantages: z.array(z.string().max(500)).max(15),
  requiredEffort: z.string().max(400),
  timeHorizon: z.string().max(200),
  assumptions: z.array(z.string().max(500)).max(15),
  uncertainties: z.array(z.string().max(500)).max(15),
  benefitScore: z.number().min(1).max(10),
  riskScore: z.number().min(1).max(10),
  effortScore: z.number().min(1).max(10),
});

const futureActionTaskSchema = z.object({
  id: z.string().max(120),
  horizon: z.enum(['daily', 'weekly', 'monthly', 'long-term']),
  title: z.string().max(200),
  description: z.string().max(600).optional(),
  dueLabel: z.string().max(100).optional(),
  completed: z.boolean(),
  isCustom: z.boolean().optional(),
});

const futureActionPlanSchema = z.object({
  id: z.string().max(120),
  scenarioKind: z.enum(['best', 'likely', 'risk']),
  scenarioTitle: z.string().max(200),
  createdAt: z.string().max(80),
  updatedAt: z.string().max(80),
  summary: z.string().max(1200),
  deadlinesSummary: z.string().max(600),
  tasks: z.array(futureActionTaskSchema).max(60),
});

const futureProgressEntrySchema = z.object({
  id: z.string().max(120),
  date: z.string().max(80),
  note: z.string().max(1200),
  actualProgressPercent: z.number().min(0).max(100),
  decisionChange: z.string().max(600).optional(),
});

const futureMessageSchema = z.object({
  id: z.string().max(120),
  role: z.enum(['user', 'assistant']),
  content: z.string().max(60_000),
  createdAt: z.string().max(80),
  scenarios: z.array(futureScenarioSchema).max(3).optional(),
  decisionTopic: z.string().max(300).optional(),
  error: z.string().max(1000).optional(),
});

const futureConversationSchema = z.object({
  id: z.string().max(120),
  title: z.string().trim().min(1).max(160),
  decisionTopic: z.string().max(300).optional(),
  createdAt: z.string().max(80),
  updatedAt: z.string().max(80),
  messages: z.array(futureMessageSchema).max(200),
  scenarios: z.array(futureScenarioSchema).max(3).optional(),
  scenariosGeneratedAt: z.string().max(80).optional(),
  selectedScenarioKind: z.enum(['best', 'likely', 'risk']).optional(),
  actionPlan: futureActionPlanSchema.optional(),
  savedToTracker: z.boolean().optional(),
  trackerStatus: z.enum(['exploring', 'in-progress', 'pivoted', 'completed']).optional(),
  progressPercent: z.number().min(0).max(100).optional(),
  progressEntries: z.array(futureProgressEntrySchema).max(100).optional(),
  recommendation: z.string().max(20_000).optional(),
  recommendationUpdatedAt: z.string().max(80).optional(),
});

app.get('/api/future-mirror/conversations', requireAuth, async (req: AuthedRequest, res) => {
  const list = await listUserFutureConversations(req.authUser!.id);
  res.json({ conversations: list });
});

app.get('/api/future-mirror/conversations/:id', requireAuth, async (req: AuthedRequest, res) => {
  const found = await getUserFutureConversation(req.authUser!.id, String(req.params.id));
  if (!found) {
    res.status(404).json({ error: 'Future Mirror conversation not found.' });
    return;
  }
  res.json({ conversation: found });
});

app.post('/api/future-mirror/conversations', requireAuth, async (req: AuthedRequest, res) => {
  const parsed = futureConversationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid Future Mirror conversation.' });
    return;
  }
  try {
    const saved = await upsertUserFutureConversation(
      req.authUser!.id,
      parsed.data as FutureMirrorConversation
    );
    res.status(201).json({ conversation: saved });
  } catch (err) {
    if ((err as Error).message === 'FORBIDDEN') {
      res.status(403).json({ error: 'Not authorized to modify this conversation.' });
      return;
    }
    res.status(500).json({ error: 'Unable to save Future Mirror conversation.' });
  }
});

app.delete('/api/future-mirror/conversations/:id', requireAuth, async (req: AuthedRequest, res) => {
  const removed = await deleteUserFutureConversation(req.authUser!.id, String(req.params.id));
  if (!removed) {
    res.status(404).json({ error: 'Future Mirror conversation not found.' });
    return;
  }
  res.json({ ok: true });
});

app.post('/api/future-mirror/chat/stream', aiRateLimit, async (req: AuthedRequest, res: Response) => {
  const schema = z.object({
    messages: z.array(futureMessageSchema).min(1).max(60),
    priorDecisionSummaries: z
      .array(
        z.object({
          title: z.string().max(160),
          decisionTopic: z.string().max(300).optional(),
          status: z.string().max(40).optional(),
        })
      )
      .max(15)
      .optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid Future Mirror chat request.' });
    return;
  }
  if (!isGeminiConfigured()) {
    res.status(503).json({ error: 'GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.' });
    return;
  }

  const effectiveMemories: MemoryItem[] = req.authUser
    ? await listUserMemories(req.authUser.id)
    : [];

  let serverPrior = parsed.data.priorDecisionSummaries;
  if (req.authUser && (!serverPrior || serverPrior.length === 0)) {
    const saved = await listUserFutureConversations(req.authUser.id);
    serverPrior = saved.slice(0, 8).map((c) => ({
      title: c.title,
      decisionTopic: c.decisionTopic,
      status: c.trackerStatus,
    }));
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const abortController = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) abortController.abort();
  });

  const sendEvent = (event: string, data: unknown) => {
    if (res.writableEnded) return;
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  try {
    await streamFutureMirrorChat({
      messages: parsed.data.messages as FutureMirrorMessage[],
      memories: effectiveMemories,
      priorDecisionSummaries: serverPrior,
      signal: abortController.signal,
      onText: (delta) => sendEvent('delta', { text: delta }),
    });
    sendEvent('done', { ok: true });
  } catch (err) {
    if (!abortController.signal.aborted) {
      const formatted = formatGeminiErrorMessage(err);
      sendEvent('error', { message: formatted.message, status: formatted.status });
    }
  } finally {
    if (!res.writableEnded) res.end();
  }
});

app.post('/api/future-mirror/scenarios', aiRateLimit, async (req: AuthedRequest, res: Response) => {
  const schema = z.object({
    decisionTopic: z.string().trim().min(4, 'Describe your decision or future goal in at least a few words.').max(1000),
    messages: z.array(futureMessageSchema).max(40).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid scenario request.' });
    return;
  }
  if (!isGeminiConfigured()) {
    res.status(503).json({ error: 'GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.' });
    return;
  }
  try {
    const memories = req.authUser ? await listUserMemories(req.authUser.id) : [];
    const result = await generateFutureScenarios({
      decisionTopic: parsed.data.decisionTopic,
      messages: parsed.data.messages as FutureMirrorMessage[] | undefined,
      memories,
    });
    res.json(result);
  } catch (err) {
    const formatted = formatGeminiErrorMessage(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/future-mirror/action-plan', aiRateLimit, async (req: AuthedRequest, res: Response) => {
  const schema = z.object({
    decisionTopic: z.string().trim().min(3).max(1000),
    scenario: futureScenarioSchema,
    scenarioKind: z.enum(['best', 'likely', 'risk']),
    messages: z.array(futureMessageSchema).max(40).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid action plan request.' });
    return;
  }
  if (!isGeminiConfigured()) {
    res.status(503).json({ error: 'GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.' });
    return;
  }
  try {
    const memories = req.authUser ? await listUserMemories(req.authUser.id) : [];
    const actionPlan = await generateFutureActionPlan({
      decisionTopic: parsed.data.decisionTopic,
      scenario: parsed.data.scenario as FutureScenario,
      scenarioKind: parsed.data.scenarioKind,
      messages: parsed.data.messages as FutureMirrorMessage[] | undefined,
      memories,
    });
    res.json({ actionPlan });
  } catch (err) {
    const formatted = formatGeminiErrorMessage(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/future-mirror/recommendation', aiRateLimit, async (req: AuthedRequest, res: Response) => {
  const schema = z.object({
    decisionTopic: z.string().trim().min(2).max(1000),
    selectedScenario: futureScenarioSchema.optional(),
    actionPlan: futureActionPlanSchema.optional(),
    progressPercent: z.number().min(0).max(100),
    trackerStatus: z.string().max(40),
    progressEntries: z.array(futureProgressEntrySchema).max(50),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid recommendation request.' });
    return;
  }
  if (!isGeminiConfigured()) {
    res.status(503).json({ error: 'GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.' });
    return;
  }
  try {
    const recommendation = await generateTrackerRecommendation({
      decisionTopic: parsed.data.decisionTopic,
      selectedScenario: parsed.data.selectedScenario as FutureScenario | undefined,
      actionPlan: parsed.data.actionPlan as FutureActionPlan | undefined,
      progressPercent: parsed.data.progressPercent,
      trackerStatus: parsed.data.trackerStatus,
      progressEntries: parsed.data.progressEntries as FutureProgressEntry[],
    });
    res.json({ recommendation });
  } catch (err) {
    const formatted = formatGeminiErrorMessage(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// Error handler fallback for API routes
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Clean global error handler (handles malformed JSON, oversized bodies, unexpected errors)
app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
  const anyErr = err as { type?: string; status?: number; statusCode?: number; message?: string } | undefined;
  if (anyErr?.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'Invalid JSON request body.' });
    return;
  }
  if (anyErr?.type === 'entity.too.large') {
    res.status(413).json({ error: 'Request payload is too large.' });
    return;
  }
  const status =
    typeof anyErr?.status === 'number'
      ? anyErr.status
      : typeof anyErr?.statusCode === 'number'
      ? anyErr.statusCode
      : 500;
  if (req.path.startsWith('/api')) {
    res.status(status >= 400 && status < 600 ? status : 500).json({
      error: status >= 500 ? 'Internal server error.' : anyErr?.message || 'Request failed.',
    });
    return;
  }
  res.status(status >= 400 && status < 600 ? status : 500).send('Internal server error');
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SV AI server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SV AI server:', err);
  process.exit(1);
});

export type ThemeMode = 'obsidian' | 'royal' | 'ivory';

export type AppView = 'chat' | 'future-mirror' | 'memory' | 'python' | 'apps' | 'settings' | 'about';

export type ReasoningMode = 'fast' | 'balanced' | 'deep' | 'forecast';

export type MemoryCategory = 'preference' | 'fact' | 'goal' | 'study' | 'work';

export interface MemoryItem {
  id: string;
  content: string;
  category: MemoryCategory;
  createdAt: string;
  updatedAt: string;
}

export interface VoiceSettings {
  autoSpeak: boolean;
  voiceURI: string;
  rate: number;
  pitch: number;
  recognitionLang: string;
}

export type AppLanguage = 'en' | 'te' | 'hi' | 'ta' | 'kn' | 'es' | 'fr';

export type ResponseStyle = 'balanced' | 'concise' | 'detailed' | 'tutor' | 'professional';

export type FontSizePref = 'small' | 'normal' | 'large';

export type ChatWidthPref = 'compact' | 'comfortable' | 'wide';

export interface AppPreferences {
  language: AppLanguage;
  responseStyle: ResponseStyle;
  customInstructions: string;
  memoryEnabled: boolean;
  enterToSend: boolean;
  showTimestamps: boolean;
  chatWidth: ChatWidthPref;
  notificationsEnabled: boolean;
  soundOnComplete: boolean;
  browserNotifications: boolean;
  fontSize: FontSizePref;
  highContrast: boolean;
  reduceMotion: boolean;
}

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  bio: string;
  theme: ThemeMode;
  voiceSettings: VoiceSettings;
  preferences?: AppPreferences;
  createdAt: string;
  updatedAt: string;
}

export interface Attachment {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  kind: 'image' | 'pdf' | 'text';
  dataBase64?: string;
  extractedText?: string;
  pageCountHint?: string;
  truncated?: boolean;
}

export interface CitationSource {
  title?: string;
  url: string;
}

export interface WebPageDigest {
  url: string;
  title: string;
  excerpt: string;
  text: string;
  fetchedAt: string;
  truncated?: boolean;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  attachments?: Attachment[];
  sources?: CitationSource[];
  usedWebSearch?: boolean;
  reasoningMode?: ReasoningMode;
  error?: string;
}

export interface Conversation {
  id: string;
  title: string;
  pinned?: boolean;
  createdAt: string;
  updatedAt: string;
  messages: ChatMessage[];
}

export interface HealthCapabilities {
  geminiConfigured: boolean;
  webSearchAvailable: boolean;
  webFetchAvailable: boolean;
  emailResetConfigured: boolean;
  workspaceConfigured: boolean;
  maxUploadBytes: number;
}

export const DEFAULT_VOICE_SETTINGS: VoiceSettings = {
  autoSpeak: false,
  voiceURI: '',
  rate: 1.0,
  pitch: 1.0,
  recognitionLang: 'en-US',
};

export const DEFAULT_APP_PREFERENCES: AppPreferences = {
  language: 'en',
  responseStyle: 'balanced',
  customInstructions: '',
  memoryEnabled: true,
  enterToSend: true,
  showTimestamps: true,
  chatWidth: 'comfortable',
  notificationsEnabled: true,
  soundOnComplete: false,
  browserNotifications: false,
  fontSize: 'normal',
  highContrast: false,
  reduceMotion: false,
};

// ---- SV FUTURE MIRROR ----
export type FutureScenarioKind = 'best' | 'likely' | 'risk';

export type FutureActionHorizon = 'daily' | 'weekly' | 'monthly' | 'long-term';

export type FutureTrackerStatus = 'exploring' | 'in-progress' | 'pivoted' | 'completed';

export interface FutureScenario {
  kind: FutureScenarioKind;
  title: string;
  summary: string;
  outcome: string;
  opportunities: string[];
  benefits: string[];
  actionsRequired: string[];
  helpfulFactors: string[];
  challenges: string[];
  warningSigns: string[];
  obstacles: string[];
  preventionStrategies: string[];
  advantages: string[];
  disadvantages: string[];
  requiredEffort: string;
  timeHorizon: string;
  assumptions: string[];
  uncertainties: string[];
  benefitScore: number; // 1-10 comparative indicator
  riskScore: number; // 1-10 comparative indicator
  effortScore: number; // 1-10 comparative indicator
}

export interface FutureActionTask {
  id: string;
  horizon: FutureActionHorizon;
  title: string;
  description?: string;
  dueLabel?: string;
  completed: boolean;
  isCustom?: boolean;
}

export interface FutureActionPlan {
  id: string;
  scenarioKind: FutureScenarioKind;
  scenarioTitle: string;
  createdAt: string;
  updatedAt: string;
  summary: string;
  deadlinesSummary: string;
  tasks: FutureActionTask[];
}

export interface FutureProgressEntry {
  id: string;
  date: string;
  note: string;
  actualProgressPercent: number;
  decisionChange?: string;
}

export interface FutureMirrorMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  scenarios?: FutureScenario[];
  decisionTopic?: string;
  error?: string;
}

export interface FutureMirrorConversation {
  id: string;
  title: string;
  decisionTopic?: string;
  createdAt: string;
  updatedAt: string;
  messages: FutureMirrorMessage[];
  scenarios?: FutureScenario[];
  scenariosGeneratedAt?: string;
  selectedScenarioKind?: FutureScenarioKind;
  actionPlan?: FutureActionPlan;
  savedToTracker?: boolean;
  trackerStatus?: FutureTrackerStatus;
  progressPercent?: number;
  progressEntries?: FutureProgressEntry[];
  recommendation?: string;
  recommendationUpdatedAt?: string;
}

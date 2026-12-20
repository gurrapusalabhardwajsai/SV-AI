import type {
  AppPreferences,
  Conversation,
  FutureMirrorConversation,
  MemoryItem,
  ReasoningMode,
  ThemeMode,
  VoiceSettings,
} from '../types.ts';
import { DEFAULT_APP_PREFERENCES, DEFAULT_VOICE_SETTINGS } from '../types.ts';

const GUEST_CHATS_KEY = 'sv_ai_guest_conversations_v1';
const GUEST_FUTURE_CHATS_KEY = 'sv_ai_future_mirror_guest_v1';
const GUEST_MEMORIES_KEY = 'sv_ai_guest_memories_v1';
const THEME_KEY = 'sv_ai_theme_v1';
const VOICE_KEY = 'sv_ai_voice_v1';
const GUEST_NAME_KEY = 'sv_ai_guest_name_v1';
const DEFAULT_MODE_KEY = 'sv_ai_default_mode_v1';
const SIDEBAR_COLLAPSED_KEY = 'sv_ai_sidebar_collapsed_v1';
const PREFERENCES_KEY = 'sv_ai_preferences_v1';

export function loadGuestConversations(): Conversation[] {
  try {
    const raw = localStorage.getItem(GUEST_CHATS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveGuestConversations(conversations: Conversation[]): void {
  try {
    // Strip massive base64 payloads only if storage quota hits an error
    localStorage.setItem(GUEST_CHATS_KEY, JSON.stringify(conversations));
  } catch {
    try {
      const compact = conversations.slice(0, 25).map((conv) => ({
        ...conv,
        messages: conv.messages.map((m) => ({
          ...m,
          attachments: m.attachments?.map((a) =>
            a.kind === 'image' || a.kind === 'pdf'
              ? { ...a, dataBase64: undefined }
              : a
          ),
        })),
      }));
      localStorage.setItem(GUEST_CHATS_KEY, JSON.stringify(compact));
    } catch {
      // ignore if browser storage is fully blocked
    }
  }
}

export function loadStoredTheme(): ThemeMode {
  try {
    const val = localStorage.getItem(THEME_KEY);
    if (val === 'obsidian' || val === 'royal' || val === 'ivory') return val;
  } catch {
    // ignore
  }
  return 'obsidian';
}

export function saveStoredTheme(theme: ThemeMode): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // ignore
  }
}

export function loadStoredVoiceSettings(): VoiceSettings {
  try {
    const raw = localStorage.getItem(VOICE_KEY);
    if (!raw) return { ...DEFAULT_VOICE_SETTINGS };
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_VOICE_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_VOICE_SETTINGS };
  }
}

export function saveStoredVoiceSettings(settings: VoiceSettings): void {
  try {
    localStorage.setItem(VOICE_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}

export function loadGuestDisplayName(): string {
  try {
    return localStorage.getItem(GUEST_NAME_KEY) || 'Guest User';
  } catch {
    return 'Guest User';
  }
}

export function saveGuestDisplayName(name: string): void {
  try {
    localStorage.setItem(GUEST_NAME_KEY, name.trim() || 'Guest User');
  } catch {
    // ignore
  }
}

export function loadGuestMemories(): MemoryItem[] {
  try {
    const raw = localStorage.getItem(GUEST_MEMORIES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveGuestMemories(memories: MemoryItem[]): void {
  try {
    localStorage.setItem(GUEST_MEMORIES_KEY, JSON.stringify(memories));
  } catch {
    // ignore
  }
}

export function loadStoredDefaultMode(): ReasoningMode {
  try {
    const val = localStorage.getItem(DEFAULT_MODE_KEY);
    if (val === 'fast' || val === 'balanced' || val === 'deep' || val === 'forecast') return val;
  } catch {
    // ignore
  }
  return 'fast';
}

export function saveStoredDefaultMode(mode: ReasoningMode): void {
  try {
    localStorage.setItem(DEFAULT_MODE_KEY, mode);
  } catch {
    // ignore
  }
}

export function loadSidebarCollapsed(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveSidebarCollapsed(collapsed: boolean): void {
  try {
    localStorage.setItem(SIDEBAR_COLLAPSED_KEY, collapsed ? 'true' : 'false');
  } catch {
    // ignore
  }
}

export function loadGuestFutureConversations(): FutureMirrorConversation[] {
  try {
    const raw = localStorage.getItem(GUEST_FUTURE_CHATS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveGuestFutureConversations(conversations: FutureMirrorConversation[]): void {
  try {
    localStorage.setItem(GUEST_FUTURE_CHATS_KEY, JSON.stringify(conversations.slice(0, 60)));
  } catch {
    // ignore if storage quota exceeded
  }
}

export function loadStoredPreferences(): AppPreferences {
  try {
    const raw = localStorage.getItem(PREFERENCES_KEY);
    if (!raw) return { ...DEFAULT_APP_PREFERENCES };
    const parsed = JSON.parse(raw) as Partial<AppPreferences>;
    return { ...DEFAULT_APP_PREFERENCES, ...parsed };
  } catch {
    return { ...DEFAULT_APP_PREFERENCES };
  }
}

export function saveStoredPreferences(prefs: AppPreferences): void {
  try {
    localStorage.setItem(PREFERENCES_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}

export function clearLocalBrowserData(): void {
  try {
    localStorage.removeItem(GUEST_CHATS_KEY);
    localStorage.removeItem(GUEST_FUTURE_CHATS_KEY);
    localStorage.removeItem(GUEST_MEMORIES_KEY);
    localStorage.removeItem(GUEST_NAME_KEY);
    localStorage.removeItem(DEFAULT_MODE_KEY);
    localStorage.removeItem(PREFERENCES_KEY);
  } catch {
    // ignore
  }
}

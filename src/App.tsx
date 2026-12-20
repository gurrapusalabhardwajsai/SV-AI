import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  BookOpen,
  Code2,
  FileSpreadsheet,
  FileText,
  Globe,
  Languages,
  Link2,
  Loader2,
  Menu,
  Mic,
  MicOff,
  Paperclip,
  Plus,
  QrCode,
  Square,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  addServerMemory,
  clearServerConversations,
  clearServerMemories,
  deleteServerConversation,
  deleteServerMemory,
  fetchCurrentUser,
  fetchWebPagesApi,
  generateTitleApi,
  listServerConversations,
  listServerMemories,
  logoutUser,
  patchServerConversation,
  saveServerConversation,
  streamChatApi,
  updateProfileApi,
  uploadAndProcessFile,
} from './lib/api.ts';
import {
  clearLocalBrowserData,
  loadGuestConversations,
  loadGuestDisplayName,
  loadGuestMemories,
  loadSidebarCollapsed,
  loadStoredDefaultMode,
  loadStoredPreferences,
  loadStoredTheme,
  loadStoredVoiceSettings,
  saveGuestConversations,
  saveGuestDisplayName,
  saveGuestMemories,
  saveSidebarCollapsed,
  saveStoredDefaultMode,
  saveStoredPreferences,
  saveStoredTheme,
  saveStoredVoiceSettings,
} from './lib/localHistory.ts';
import { useVoiceAssistant } from './hooks/useVoice.ts';
import type {
  AppPreferences,
  AppView,
  Attachment,
  ChatMessage,
  Conversation,
  MemoryCategory,
  MemoryItem,
  ReasoningMode,
  ThemeMode,
  UserProfile,
  VoiceSettings,
  WebPageDigest,
} from './types.ts';
import { DEFAULT_APP_PREFERENCES } from './types.ts';
import { BrandMark } from './components/BrandMark.tsx';
import { Sidebar } from './components/Sidebar.tsx';
import { ChatMessageItem } from './components/ChatMessageItem.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { SettingsView } from './components/SettingsView.tsx';
import { AboutView } from './components/AboutView.tsx';
import { MemoryView } from './components/MemoryView.tsx';
import { PythonLabView } from './components/PythonLabView.tsx';
import { WorkspaceAppsView } from './components/WorkspaceAppsView.tsx';
import { StartupNamamScreen } from './components/StartupNamamScreen.tsx';
import { FutureMirrorView } from './components/FutureMirrorView.tsx';
import { MobileQrModal } from './components/MobileQrModal.tsx';

const ACCEPTED_FILE_TYPES =
  '.pdf,.doc,.docx,.txt,.md,.csv,.tsv,.xlsx,.xls,.json,.xml,.yaml,.yml,.html,.css,.js,.jsx,.ts,.tsx,.py,.java,.c,.cpp,.h,.cs,.go,.rs,.sql,.png,.jpg,.jpeg,.webp,.gif';

const REASONING_MODES: Array<{ id: ReasoningMode; label: string; shortDesc: string; title: string }> = [
  { id: 'fast', label: 'Fast', shortDesc: 'Quick responses', title: 'Fast everyday responses' },
  { id: 'balanced', label: 'Balanced', shortDesc: 'Speed & depth', title: 'Clear step-by-step explanations' },
  { id: 'deep', label: 'Deep', shortDesc: 'Detailed reasoning', title: 'Rigorous multi-step reasoning and math verification' },
  { id: 'forecast', label: 'Forecast', shortDesc: 'Scenario analysis', title: 'Data-based scenarios and uncertainty analysis' },
];

const STARTER_PROMPTS = [
  {
    icon: BookOpen,
    title: 'Explain deeply',
    modeLabel: 'Deep reasoning',
    prompt: 'Explain how transformer attention works step-by-step with a simple example and math intuition.',
    reasoningMode: 'deep' as ReasoningMode,
  },
  {
    icon: TrendingUp,
    title: 'Forecast & analyze',
    modeLabel: 'Forecast analysis',
    prompt: 'Analyze the likely 5-year adoption scenarios for solar + battery storage in India with probability ranges and key uncertainties.',
    reasoningMode: 'forecast' as ReasoningMode,
  },
  {
    icon: Code2,
    title: 'Write runnable Python',
    modeLabel: 'Balanced mode',
    prompt: 'Write a clean Python script that computes compound growth and prints a 5-year projection table.',
    reasoningMode: 'balanced' as ReasoningMode,
  },
  {
    icon: Languages,
    title: 'Translate naturally',
    modeLabel: 'Fast mode',
    prompt: 'Translate "Knowledge is the greatest treasure" into Telugu, Hindi, and Tamil with pronunciation.',
    reasoningMode: 'fast' as ReasoningMode,
  },
];

function uid(): string {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function extractUrlsFromText(text: string): string[] {
  const matches = text.match(/https?:\/\/[^\s)>"']+/gi) || [];
  return Array.from(new Set(matches.map((u) => u.replace(/[.,;!?]+$/, '')))).slice(0, 4);
}

function playCompletionChime(): void {
  try {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.045, ctx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.28);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.3);
    window.setTimeout(() => ctx.close().catch(() => {}), 500);
  } catch {
    // ignore audio playback restrictions
  }
}

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('chat');
  const [sidebarOpenMobile, setSidebarOpenMobile] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => loadSidebarCollapsed());

  const [user, setUser] = useState<UserProfile | null>(null);
  const [guestName, setGuestName] = useState<string>(() => loadGuestDisplayName());
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const [theme, setTheme] = useState<ThemeMode>(() => loadStoredTheme());
  const [preferences, setPreferences] = useState<AppPreferences>(() => loadStoredPreferences());
  const [voiceSettings, setVoiceSettings] = useState<VoiceSettings>(() => loadStoredVoiceSettings());
  const [defaultReasoningMode, setDefaultReasoningMode] = useState<ReasoningMode>(() =>
    loadStoredDefaultMode()
  );

  const [conversations, setConversations] = useState<Conversation[]>(() => loadGuestConversations());
  const [memories, setMemories] = useState<MemoryItem[]>(() => loadGuestMemories());
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [pythonLabCode, setPythonLabCode] = useState('');

  const [input, setInput] = useState('');
  const [pendingAttachments, setPendingAttachments] = useState<Attachment[]>([]);
  const [pendingWebPages, setPendingWebPages] = useState<WebPageDigest[]>([]);
  const [showUrlBar, setShowUrlBar] = useState(false);
  const [urlInput, setUrlInput] = useState('');
  const [fetchingUrl, setFetchingUrl] = useState(false);

  const [uploadingFile, setUploadingFile] = useState(false);
  const [reasoningMode, setReasoningMode] = useState<ReasoningMode>(() => loadStoredDefaultMode());
  const [webSearchEnabled, setWebSearchEnabled] = useState(false);

  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingMessageId, setStreamingMessageId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ kind: 'info' | 'err'; text: string } | null>(null);
  const [showStartupScreen, setShowStartupScreen] = useState(true);
  const [mobileQrOpen, setMobileQrOpen] = useState(false);
  const handleStartupComplete = useCallback(() => setShowStartupScreen(false), []);

  const abortRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const userScrolledUpRef = useRef(false);
  const voiceDraftPrefixRef = useRef('');

  const {
    ttsSupported,
    isListening,
    voiceError,
    setVoiceError,
    speakingMessageId,
    availableVoices,
    startListening,
    stopListening,
    speakText,
    stopSpeaking,
  } = useVoiceAssistant(voiceSettings);

  const notificationsEnabledRef = useRef(preferences.notificationsEnabled);
  notificationsEnabledRef.current = preferences.notificationsEnabled;

  const showToast = useCallback((text: string, kind: 'info' | 'err' = 'info') => {
    if (kind === 'info' && !notificationsEnabledRef.current) return;
    setToast({ text, kind });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4800);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (voiceError) {
      showToast(voiceError, 'err');
      setVoiceError(null);
    }
  }, [voiceError, setVoiceError, showToast]);

  // Sync theme classes to <html>
  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('dark', 'theme-royal');
    if (theme === 'obsidian') {
      root.classList.add('dark');
    } else if (theme === 'royal') {
      root.classList.add('dark', 'theme-royal');
    }
    saveStoredTheme(theme);
  }, [theme]);

  useEffect(() => {
    saveStoredVoiceSettings(voiceSettings);
  }, [voiceSettings]);

  useEffect(() => {
    saveSidebarCollapsed(sidebarCollapsed);
  }, [sidebarCollapsed]);

  useEffect(() => {
    saveStoredDefaultMode(defaultReasoningMode);
  }, [defaultReasoningMode]);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.fontSize = preferences.fontSize;
    root.dataset.highContrast = preferences.highContrast ? 'true' : 'false';
    root.dataset.reduceMotion = preferences.reduceMotion ? 'true' : 'false';
    root.lang = preferences.language;
    saveStoredPreferences(preferences);
  }, [preferences]);

  // Initial session load
  useEffect(() => {
    let active = true;
    fetchCurrentUser()
      .then(async (currentUser) => {
        if (!active) return;
        if (currentUser) {
          setUser(currentUser);
          setTheme(currentUser.theme);
          setVoiceSettings(currentUser.voiceSettings);
          if (currentUser.preferences) {
            setPreferences({ ...DEFAULT_APP_PREFERENCES, ...currentUser.preferences });
          }
          const [list, memList] = await Promise.all([
            listServerConversations(),
            listServerMemories(),
          ]);
          if (active) {
            setConversations(list);
            setMemories(memList);
          }
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  // Persist guest conversations & memories locally when signed out
  useEffect(() => {
    if (!user) {
      saveGuestConversations(conversations);
    }
  }, [conversations, user]);

  useEffect(() => {
    if (!user) {
      saveGuestMemories(memories);
    }
  }, [memories, user]);

  // Auto-resize composer textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [input]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) ?? null,
    [conversations, activeConversationId]
  );

  useEffect(() => {
    if (!userScrolledUpRef.current) {
      messagesEndRef.current?.scrollIntoView({ behavior: isStreaming ? 'auto' : 'smooth' });
    }
  }, [activeConversation?.messages, isStreaming]);

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    userScrolledUpRef.current = distanceFromBottom > 120;
  };

  const syncConversationToServer = useCallback(
    async (conv: Conversation) => {
      if (!user) return;
      try {
        await saveServerConversation(conv);
      } catch (err) {
        showToast((err as Error).message || 'Could not save conversation to account.', 'err');
      }
    },
    [user, showToast]
  );

  const handleAuthenticated = async (signedInUser: UserProfile) => {
    setUser(signedInUser);
    setTheme(signedInUser.theme);
    setVoiceSettings(signedInUser.voiceSettings);
    if (signedInUser.preferences) {
      setPreferences({ ...DEFAULT_APP_PREFERENCES, ...signedInUser.preferences });
    }
    setActiveConversationId(null);
    try {
      const [serverList, serverMemories] = await Promise.all([
        listServerConversations(),
        listServerMemories(),
      ]);
      setConversations(serverList);
      setMemories(serverMemories);
    } catch {
      setConversations([]);
      setMemories([]);
    }
    showToast(`Welcome, ${signedInUser.name}.`);
  };

  const handleLogout = async () => {
    abortRef.current?.abort();
    stopSpeaking();
    stopListening();
    await logoutUser();
    setUser(null);
    setActiveConversationId(null);
    setConversations(loadGuestConversations());
    setMemories(loadGuestMemories());
    showToast('Signed out.');
  };

  const handleThemeChange = async (nextTheme: ThemeMode) => {
    setTheme(nextTheme);
    if (user) {
      try {
        const updated = await updateProfileApi({ theme: nextTheme });
        setUser(updated);
      } catch (err) {
        showToast((err as Error).message || 'Could not sync theme to your account.', 'err');
      }
    }
  };

  const handleVoiceSettingsChange = async (next: VoiceSettings) => {
    setVoiceSettings(next);
    if (user) {
      try {
        const updated = await updateProfileApi({ voiceSettings: next });
        setUser(updated);
      } catch (err) {
        showToast((err as Error).message || 'Could not sync voice settings to your account.', 'err');
      }
    }
  };

  const handlePreferencesChange = async (next: AppPreferences) => {
    setPreferences(next);
    if (user) {
      try {
        const updated = await updateProfileApi({ preferences: next });
        setUser(updated);
      } catch (err) {
        showToast((err as Error).message || 'Could not sync preferences to your account.', 'err');
      }
    }
  };

  const handleResetLocalData = () => {
    clearLocalBrowserData();
    setGuestName('Guest User');
    setDefaultReasoningMode('fast');
    setReasoningMode('fast');
    setPreferences({ ...DEFAULT_APP_PREFERENCES });
    if (!user) {
      setConversations([]);
      setMemories([]);
      setActiveConversationId(null);
    }
    notificationsEnabledRef.current = true;
    showToast('Local browser data and preferences reset.');
  };

  // Memory handlers
  const handleAddMemory = async (content: string, category: MemoryCategory = 'fact') => {
    if (user) {
      try {
        const saved = await addServerMemory(content, category);
        setMemories((prev) => [saved, ...prev]);
        showToast('Saved to your private memory.');
      } catch (err) {
        showToast((err as Error).message || 'Could not save memory.', 'err');
      }
      return;
    }
    const now = new Date().toISOString();
    const item: MemoryItem = {
      id: uid(),
      content: content.trim().slice(0, 600),
      category,
      createdAt: now,
      updatedAt: now,
    };
    setMemories((prev) => [item, ...prev].slice(0, 100));
    showToast('Saved to local memory.');
  };

  const handleDeleteMemory = async (id: string) => {
    if (user) {
      try {
        await deleteServerMemory(id);
      } catch (err) {
        showToast((err as Error).message || 'Could not delete memory.', 'err');
        return;
      }
    }
    setMemories((prev) => prev.filter((m) => m.id !== id));
  };

  const handleClearMemories = async () => {
    if (user) {
      await clearServerMemories();
    }
    setMemories([]);
    showToast('All saved memories cleared.');
  };

  // Web URL Fetch handler
  const handleFetchUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = urlInput.trim();
    if (!raw) return;
    const normalized = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    setFetchingUrl(true);
    try {
      const res = await fetchWebPagesApi([normalized]);
      setPendingWebPages((prev) => {
        const existing = new Set(prev.map((p) => p.url));
        const merged = [...prev];
        for (const page of res.pages) {
          if (!existing.has(page.url)) merged.push(page);
        }
        return merged.slice(0, 4);
      });
      setUrlInput('');
      setShowUrlBar(false);
      showToast(`Fetched "${res.pages[0]?.title || normalized}".`);
    } catch (err) {
      showToast((err as Error).message || 'Could not fetch web page.', 'err');
    } finally {
      setFetchingUrl(false);
    }
  };

  const handleNewChat = () => {
    abortRef.current?.abort();
    setIsStreaming(false);
    setStreamingMessageId(null);
    setActiveConversationId(null);
    setActiveView('chat');
    setInput('');
    setPendingAttachments([]);
    setPendingWebPages([]);
    userScrolledUpRef.current = false;
    window.setTimeout(() => textareaRef.current?.focus(), 60);
  };

  const handleSelectConversation = (id: string) => {
    if (isStreaming) {
      abortRef.current?.abort();
      setIsStreaming(false);
      setStreamingMessageId(null);
    }
    setActiveConversationId(id);
    setActiveView('chat');
    userScrolledUpRef.current = false;
  };

  const handleRenameConversation = async (id: string, title: string) => {
    setConversations((prev) =>
      prev.map((c) => (c.id === id ? { ...c, title, updatedAt: new Date().toISOString() } : c))
    );
    if (user) {
      try {
        await patchServerConversation(id, { title });
      } catch (err) {
        showToast((err as Error).message || 'Could not rename chat.', 'err');
      }
    }
  };

  const handleTogglePinConversation = async (id: string) => {
    const target = conversations.find((c) => c.id === id);
    if (!target) return;
    const nextPinned = !target.pinned;
    setConversations((prev) =>
      prev.map((c) => (c.id === id ? { ...c, pinned: nextPinned } : c))
    );
    if (user) {
      try {
        await patchServerConversation(id, { pinned: nextPinned });
      } catch (err) {
        showToast((err as Error).message || 'Could not update pin.', 'err');
      }
    }
  };

  const handleDeleteConversation = async (id: string) => {
    setConversations((prev) => prev.filter((c) => c.id !== id));
    if (activeConversationId === id) {
      setActiveConversationId(null);
    }
    if (user) {
      try {
        await deleteServerConversation(id);
      } catch (err) {
        showToast((err as Error).message || 'Could not delete chat.', 'err');
      }
    }
  };

  const handleClearHistory = async () => {
    if (user) {
      await clearServerConversations();
    }
    setConversations([]);
    setActiveConversationId(null);
    showToast('All chat history cleared.');
  };

  const processFiles = async (files: FileList | File[]) => {
    const list = Array.from(files);
    if (list.length === 0) return;
    const remainingSlots = Math.max(0, 5 - pendingAttachments.length);
    if (remainingSlots === 0) {
      showToast('You can attach up to 5 files per message.', 'err');
      return;
    }

    setUploadingFile(true);
    try {
      for (const file of list.slice(0, remainingSlots)) {
        const processed = await uploadAndProcessFile(file);
        setPendingAttachments((prev) => [...prev, processed]);
      }
    } catch (err) {
      showToast((err as Error).message || 'File upload failed.', 'err');
    } finally {
      setUploadingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleStopGenerating = () => {
    abortRef.current?.abort();
    setIsStreaming(false);
    setStreamingMessageId(null);
  };

  const runAssistantStream = async (
    convId: string,
    historyForRequest: ChatMessage[],
    assistantMessageId: string,
    useWebSearch: boolean,
    modeToUse: ReasoningMode,
    webPagesToInclude: WebPageDigest[]
  ) => {
    const controller = new AbortController();
    abortRef.current = controller;
    setIsStreaming(true);
    setStreamingMessageId(assistantMessageId);
    userScrolledUpRef.current = false;

    let accumulatedText = '';
    let collectedSources: ChatMessage['sources'] = [];
    let errorMessage: string | undefined;

    try {
      await streamChatApi({
        messages: historyForRequest,
        webSearch: useWebSearch,
        reasoningMode: modeToUse,
        memories: user ? undefined : preferences.memoryEnabled ? memories : [],
        memoryEnabled: preferences.memoryEnabled,
        language: preferences.language,
        responseStyle: preferences.responseStyle,
        customInstructions: preferences.customInstructions,
        webPages: webPagesToInclude.length ? webPagesToInclude : undefined,
        signal: controller.signal,
        onDelta: (chunk) => {
          accumulatedText += chunk;
          setConversations((prev) =>
            prev.map((c) => {
              if (c.id !== convId) return c;
              return {
                ...c,
                updatedAt: new Date().toISOString(),
                messages: c.messages.map((m) =>
                  m.id === assistantMessageId ? { ...m, content: accumulatedText } : m
                ),
              };
            })
          );
        },
        onSources: (sources) => {
          collectedSources = sources;
          setConversations((prev) =>
            prev.map((c) => {
              if (c.id !== convId) return c;
              return {
                ...c,
                messages: c.messages.map((m) =>
                  m.id === assistantMessageId ? { ...m, sources } : m
                ),
              };
            })
          );
        },
      });
    } catch (err) {
      if (!controller.signal.aborted) {
        errorMessage = (err as Error).message || 'Unable to generate a response.';
        setConversations((prev) =>
          prev.map((c) => {
            if (c.id !== convId) return c;
            return {
              ...c,
              messages: c.messages.map((m) =>
                m.id === assistantMessageId ? { ...m, error: errorMessage } : m
              ),
            };
          })
        );
      }
    } finally {
      setIsStreaming(false);
      setStreamingMessageId(null);
      abortRef.current = null;

      let finalized: Conversation | null = null;
      setConversations((prev) =>
        prev.map((c) => {
          if (c.id !== convId) return c;
          const updated: Conversation = {
            ...c,
            updatedAt: new Date().toISOString(),
            messages: c.messages.map((m) =>
              m.id === assistantMessageId
                ? {
                    ...m,
                    content: accumulatedText,
                    sources: collectedSources?.length ? collectedSources : m.sources,
                    error: errorMessage,
                  }
                : m
            ),
          };
          finalized = updated;
          return updated;
        })
      );

      if (finalized) {
        await syncConversationToServer(finalized);
      }

      if (accumulatedText && !controller.signal.aborted && !errorMessage) {
        if (preferences.soundOnComplete) {
          playCompletionChime();
        }
        if (
          preferences.browserNotifications &&
          typeof document !== 'undefined' &&
          document.hidden &&
          typeof Notification !== 'undefined' &&
          Notification.permission === 'granted'
        ) {
          try {
            new Notification('SV AI finished responding', {
              body: accumulatedText.replace(/[#*_`>]/g, '').slice(0, 120),
            });
          } catch {
            // ignore notification errors in restricted frames
          }
        }
        if (voiceSettings.autoSpeak) {
          speakText(assistantMessageId, accumulatedText);
        }
      }
    }
  };

  const handleSend = async (
    overridePrompt?: string,
    overrideWebSearch?: boolean,
    overrideReasoning?: ReasoningMode
  ) => {
    if (isStreaming) return;
    if (isListening) stopListening();

    const text = (overridePrompt ?? input).trim();
    const attachmentsToSend = overridePrompt ? [] : pendingAttachments;
    const useWebSearch = overrideWebSearch ?? webSearchEnabled;
    const modeToUse = overrideReasoning ?? reasoningMode;
    let pagesToSend = overridePrompt ? [] : [...pendingWebPages];

    if (!text && attachmentsToSend.length === 0 && pagesToSend.length === 0) return;

    const now = new Date().toISOString();
    const isNewConv = !activeConversation;
    const convId = activeConversation?.id || uid();
    const initialTitle = isNewConv
      ? (text || attachmentsToSend[0]?.name || 'New Chat').slice(0, 48)
      : activeConversation!.title;

    const userMessage: ChatMessage = {
      id: uid(),
      role: 'user',
      content: text || `Please analyze the attached file${attachmentsToSend.length > 1 ? 's' : ''}.`,
      createdAt: now,
      attachments: attachmentsToSend.length ? attachmentsToSend : undefined,
    };

    const assistantMessageId = uid();
    const placeholderAssistant: ChatMessage = {
      id: assistantMessageId,
      role: 'assistant',
      content: '',
      createdAt: now,
      usedWebSearch: useWebSearch || pagesToSend.length > 0,
      reasoningMode: modeToUse,
    };

    const nextMessages = [...(activeConversation?.messages || []), userMessage];
    const convMessages = [...nextMessages, placeholderAssistant];
    const nextConv: Conversation = {
      id: convId,
      title: initialTitle,
      pinned: activeConversation?.pinned,
      createdAt: activeConversation?.createdAt || now,
      updatedAt: now,
      messages: convMessages,
    };

    setInput('');
    setPendingAttachments([]);
    setPendingWebPages([]);
    setActiveView('chat');
    setActiveConversationId(convId);
    setConversations((prev) => {
      const exists = prev.some((c) => c.id === convId);
      if (exists) return prev.map((c) => (c.id === convId ? nextConv : c));
      return [nextConv, ...prev];
    });

    // Auto-fetch any public URLs pasted directly in the user message if not already attached
    const inlineUrls = extractUrlsFromText(text).filter(
      (u) => !pagesToSend.some((p) => p.url === u)
    );
    if (inlineUrls.length > 0 && pagesToSend.length < 4) {
      try {
        const fetched = await fetchWebPagesApi(inlineUrls.slice(0, 4 - pagesToSend.length));
        pagesToSend = [...pagesToSend, ...fetched.pages];
        setConversations((prev) =>
          prev.map((c) =>
            c.id === convId
              ? {
                  ...c,
                  messages: c.messages.map((m) =>
                    m.id === assistantMessageId ? { ...m, usedWebSearch: true } : m
                  ),
                }
              : c
          )
        );
      } catch {
        // Proceed transparently without pretending we read the URL
      }
    }

    await runAssistantStream(
      convId,
      nextMessages,
      assistantMessageId,
      useWebSearch,
      modeToUse,
      pagesToSend
    );

    if (isNewConv && text) {
      const generatedTitle = await generateTitleApi(text);
      setConversations((prev) =>
        prev.map((c) => (c.id === convId ? { ...c, title: generatedTitle } : c))
      );
      if (user) {
        patchServerConversation(convId, { title: generatedTitle }).catch(() => {});
      }
    }
  };

  const handleRegenerate = async (assistantMessageId: string) => {
    if (!activeConversation || isStreaming) return;
    const idx = activeConversation.messages.findIndex((m) => m.id === assistantMessageId);
    if (idx <= 0) return;
    const historyUpToUser = activeConversation.messages.slice(0, idx);
    const prevAssistant = activeConversation.messages[idx];
    const newAssistantId = uid();

    const modeToUse = prevAssistant.reasoningMode || reasoningMode;
    const placeholder: ChatMessage = {
      id: newAssistantId,
      role: 'assistant',
      content: '',
      createdAt: new Date().toISOString(),
      usedWebSearch: prevAssistant.usedWebSearch,
      reasoningMode: modeToUse,
    };

    setConversations((prev) =>
      prev.map((c) =>
        c.id === activeConversation.id
          ? { ...c, updatedAt: new Date().toISOString(), messages: [...historyUpToUser, placeholder] }
          : c
      )
    );

    await runAssistantStream(
      activeConversation.id,
      historyUpToUser,
      newAssistantId,
      Boolean(prevAssistant.usedWebSearch),
      modeToUse,
      []
    );
  };

  const handleEditResend = async (userMessageId: string, newContent: string) => {
    if (!activeConversation || isStreaming) return;
    const idx = activeConversation.messages.findIndex((m) => m.id === userMessageId);
    if (idx < 0) return;
    const editedUser: ChatMessage = {
      ...activeConversation.messages[idx],
      content: newContent,
      createdAt: new Date().toISOString(),
    };
    const historyUpToUser = [...activeConversation.messages.slice(0, idx), editedUser];
    const newAssistantId = uid();
    const placeholder: ChatMessage = {
      id: newAssistantId,
      role: 'assistant',
      content: '',
      createdAt: new Date().toISOString(),
      usedWebSearch: webSearchEnabled,
      reasoningMode,
    };

    setConversations((prev) =>
      prev.map((c) =>
        c.id === activeConversation.id
          ? { ...c, updatedAt: new Date().toISOString(), messages: [...historyUpToUser, placeholder] }
          : c
      )
    );

    await runAssistantStream(
      activeConversation.id,
      historyUpToUser,
      newAssistantId,
      webSearchEnabled,
      reasoningMode,
      []
    );
  };

  const handleToggleVoiceInput = () => {
    if (isListening) {
      stopListening();
      return;
    }
    voiceDraftPrefixRef.current = input.trim() ? `${input.trim()} ` : '';
    startListening((chunk, isFinal) => {
      if (isFinal) {
        voiceDraftPrefixRef.current = `${voiceDraftPrefixRef.current}${chunk.trim()} `;
        setInput(voiceDraftPrefixRef.current);
      } else {
        setInput(`${voiceDraftPrefixRef.current}${chunk}`);
      }
    });
  };

  const handleCopyText = (text: string) => {
    navigator.clipboard.writeText(text).catch(() => {});
  };

  const handleRunPythonFromChat = (code: string) => {
    setPythonLabCode(code);
    setActiveView('python');
  };

  const handleWorkspaceToChat = (prompt: string) => {
    setActiveView('chat');
    setInput(prompt);
    window.setTimeout(() => textareaRef.current?.focus(), 60);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFile(false);
    if (e.dataTransfer.files?.length) {
      processFiles(e.dataTransfer.files);
    }
  };

  const lastAssistantId = useMemo(() => {
    const msgs = activeConversation?.messages ?? [];
    for (let i = msgs.length - 1; i >= 0; i--) {
      if (msgs[i].role === 'assistant') return msgs[i].id;
    }
    return null;
  }, [activeConversation?.messages]);

  const chatWidthClass =
    preferences.chatWidth === 'compact'
      ? 'max-w-2xl'
      : preferences.chatWidth === 'wide'
        ? 'max-w-[928px]'
        : 'max-w-3xl';

  return (
    <div
      className="flex h-[100dvh] w-full max-w-full overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]"
      onDragOver={(e) => {
        e.preventDefault();
        if (activeView === 'chat') setIsDraggingFile(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget.contains(e.relatedTarget as Node)) return;
        setIsDraggingFile(false);
      }}
      onDrop={handleDrop}
    >
      <a href="#sv-main-content" className="sv-skip-link">
        Skip to main content
      </a>
      {isDraggingFile && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
          <div className="rounded-2xl border-2 border-dashed border-[var(--accent-gold)] bg-[var(--bg-surface)] px-10 py-8 text-center">
            <Paperclip className="mx-auto mb-2 h-8 w-8 text-[var(--accent-gold)]" />
            <p className="text-base font-semibold text-[var(--text-primary)]">
              Drop files to attach to SV AI
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              PDF, DOCX, TXT, CSV, XLSX, code, or images (max 15 MB)
            </p>
          </div>
        </div>
      )}

      <Sidebar
        conversations={conversations}
        activeConversationId={activeConversationId}
        activeView={activeView}
        user={user}
        guestName={guestName}
        isOpenMobile={sidebarOpenMobile}
        isCollapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
        onCloseMobile={() => setSidebarOpenMobile(false)}
        onNewChat={handleNewChat}
        onSelectConversation={handleSelectConversation}
        onRenameConversation={handleRenameConversation}
        onTogglePinConversation={handleTogglePinConversation}
        onDeleteConversation={handleDeleteConversation}
        onNavigate={setActiveView}
        onOpenAuth={() => setAuthModalOpen(true)}
        onLogout={handleLogout}
      />

      <main id="sv-main-content" className="relative flex min-w-0 flex-1 flex-col">
        {/* Compact Mobile Top Header */}
        <header className="flex min-h-[calc(3.5rem+env(safe-area-inset-top))] shrink-0 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 pt-[env(safe-area-inset-top)] sm:px-3 lg:hidden">
          <button
            type="button"
            onClick={() => setSidebarOpenMobile(true)}
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="font-[var(--font-display)] text-base font-semibold tracking-wider text-[var(--accent-gold)] whitespace-nowrap">
            SV AI
          </span>
          <div className="flex items-center">
            <button
              type="button"
              onClick={() => setMobileQrOpen(true)}
              className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--accent-gold)]"
              aria-label="Open on mobile QR code"
            >
              <QrCode className="h-4.5 w-4.5" />
            </button>
            <button
              type="button"
              onClick={handleNewChat}
              className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--accent-gold)]"
              aria-label="New chat"
            >
              <Plus className="h-5 w-5" />
            </button>
          </div>
        </header>

        {/* Toast Banner */}
        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-none fixed top-[max(1rem,env(safe-area-inset-top))] right-3 left-3 z-50 sm:right-4 sm:left-auto sm:max-w-sm"
          >
            <div
              className={`sv-fade-in pointer-events-auto flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs leading-relaxed shadow-xl ${
                toast.kind === 'err'
                  ? 'border-[var(--danger)]/40 bg-[var(--bg-surface)] text-[var(--text-primary)]'
                  : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
              }`}
            >
              <span className="flex-1">{toast.text}</span>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="cursor-pointer p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                aria-label="Dismiss notification"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Active View Switcher */}
        {activeView === 'future-mirror' ? (
          <FutureMirrorView
            user={user}
            enterToSend={preferences.enterToSend}
            onBackToNormalChat={() => setActiveView('chat')}
            onOpenAuth={() => setAuthModalOpen(true)}
          />
        ) : activeView === 'memory' ? (
          <MemoryView
            user={user}
            memories={memories}
            onBack={() => setActiveView('chat')}
            onAddMemory={handleAddMemory}
            onDeleteMemory={handleDeleteMemory}
            onClearMemories={handleClearMemories}
          />
        ) : activeView === 'python' ? (
          <PythonLabView
            initialCode={pythonLabCode}
            onBack={() => setActiveView('chat')}
          />
        ) : activeView === 'apps' ? (
          <WorkspaceAppsView
            onBack={() => setActiveView('chat')}
            onSendToChat={handleWorkspaceToChat}
          />
        ) : activeView === 'settings' ? (
          <SettingsView
            user={user}
            guestName={guestName}
            theme={theme}
            preferences={preferences}
            voiceSettings={voiceSettings}
            availableVoices={availableVoices}
            ttsSupported={ttsSupported}
            conversations={conversations}
            memoriesCount={memories.length}
            defaultReasoningMode={defaultReasoningMode}
            sidebarCollapsed={sidebarCollapsed}
            onBack={() => setActiveView('chat')}
            onOpenMemory={() => setActiveView('memory')}
            onOpenAbout={() => setActiveView('about')}
            onThemeChange={handleThemeChange}
            onPreferencesChange={handlePreferencesChange}
            onVoiceSettingsChange={handleVoiceSettingsChange}
            onDefaultReasoningModeChange={(mode) => {
              setDefaultReasoningMode(mode);
              setReasoningMode(mode);
            }}
            onSidebarCollapsedChange={setSidebarCollapsed}
            onUserUpdated={setUser}
            onGuestNameChange={(nextName) => {
              setGuestName(nextName);
              saveGuestDisplayName(nextName);
            }}
            onClearHistory={handleClearHistory}
            onClearMemories={handleClearMemories}
            onResetLocalData={handleResetLocalData}
            onOpenAuth={() => setAuthModalOpen(true)}
            onLogout={handleLogout}
            onTestVoice={() =>
              speakText('voice-preview', 'Hello! Welcome to SV AI. How can I help you today?')
            }
            onNotify={showToast}
          />
        ) : activeView === 'about' ? (
          <AboutView
            onBack={() => setActiveView('chat')}
            onExploreFutureMirror={() => setActiveView('future-mirror')}
          />
        ) : (
          <div className="flex min-h-0 flex-1 flex-col">
            {/* Desktop Minimal Top Bar with Reasoning Mode Selector */}
            <div className="hidden h-14 shrink-0 items-center justify-between gap-4 border-b border-[var(--border-subtle)] px-6 lg:flex">
              <div className="flex min-w-0 items-center gap-2 text-sm">
                <span className="truncate font-medium text-[var(--text-primary)]">
                  {activeConversation ? activeConversation.title : 'New Conversation'}
                </span>
                {memories.length > 0 && (
                  <>
                    <span className="text-[var(--text-muted)]" aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() => setActiveView('memory')}
                      className="cursor-pointer text-xs text-[var(--text-muted)] transition-colors hover:text-[var(--accent-gold)] whitespace-nowrap"
                    >
                      {memories.length} memor{memories.length === 1 ? 'y' : 'ies'} active
                    </button>
                  </>
                )}
              </div>

              {/* Reasoning Mode Segmented Control + Active Mode Description + Mobile QR */}
              <div className="flex items-center gap-3 shrink-0">
                <span className="hidden text-xs text-[var(--text-muted)] xl:inline whitespace-nowrap">
                  {REASONING_MODES.find((m) => m.id === reasoningMode)?.shortDesc}
                </span>
                <div
                  role="tablist"
                  aria-label="AI response mode"
                  className="flex items-center gap-0.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1"
                >
                  {REASONING_MODES.map((m) => {
                    const active = reasoningMode === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        title={m.title}
                        onClick={() => setReasoningMode(m.id)}
                        className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-medium transition-all whitespace-nowrap shrink-0 ${
                          active
                            ? 'sv-gold-btn font-semibold'
                            : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {m.label}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => setMobileQrOpen(true)}
                  title="Open SV AI on mobile (QR code)"
                  aria-label="Open on mobile QR code"
                  className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--accent-gold)]"
                >
                  <QrCode className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Conversation Thread / Welcome Screen */}
            <div
              ref={scrollContainerRef}
              onScroll={handleScroll}
              className="flex-1 overflow-y-auto px-3 sm:px-6"
            >
              {!activeConversation || activeConversation.messages.length === 0 ? (
                <div
                  className={`sv-fade-in mx-auto flex min-h-full w-full ${chatWidthClass} flex-col items-center justify-center py-6 text-center sm:py-12`}
                >
                  <div className="mb-4 rounded-3xl border border-[var(--border-strong)] bg-black p-2 shadow-[var(--shadow-soft)] sm:mb-5">
                    <BrandMark size="xl" />
                  </div>
                  <h1 className="max-w-2xl text-balance font-[var(--font-display)] text-3xl font-semibold tracking-[0.08em] text-[var(--accent-gold)] sm:text-[2.65rem]">
                    SV AI
                  </h1>
                  <p className="mt-1.5 text-xs tracking-[0.08em] text-[var(--text-muted)]">
                    Sri Venkateswara Artificial Intelligence
                  </p>
                  <p className="mt-3 max-w-lg text-[0.95rem] leading-relaxed text-[var(--text-secondary)] sm:mt-4 sm:text-base">
                    Hello! Welcome to SV AI. Ask anything, analyze documents, write runnable Python, or explore scenarios with calm precision.
                  </p>

                  <div className="mt-7 grid w-full max-w-2xl gap-2.5 text-left sm:mt-9 sm:grid-cols-2 sm:gap-3">
                    {STARTER_PROMPTS.map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.title}
                          type="button"
                          onClick={() => {
                            setReasoningMode(item.reasoningMode);
                            handleSend(item.prompt, false, item.reasoningMode);
                          }}
                          className="sv-card-hover group flex cursor-pointer items-start gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-hover)] sm:gap-3.5 sm:p-4.5"
                        >
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--accent-gold-soft)] text-[var(--accent-gold)] transition-colors group-hover:border-[var(--border-strong)]">
                            <Icon className="h-4 w-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="text-sm font-semibold text-[var(--text-primary)]">
                                {item.title}
                              </span>
                            </div>
                            <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--text-muted)]">
                              {item.prompt}
                            </p>
                            <div className="mt-2 text-[11px] font-medium text-[var(--accent-gold)] opacity-85">
                              {item.modeLabel}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className={`mx-auto w-full ${chatWidthClass} space-y-6 py-5 sm:space-y-8 sm:py-8`}>
                  {activeConversation.messages.map((msg) => (
                    <ChatMessageItem
                      key={msg.id}
                      message={msg}
                      isStreaming={isStreaming && streamingMessageId === msg.id}
                      isLastAssistant={msg.id === lastAssistantId}
                      isSpeaking={speakingMessageId === msg.id}
                      ttsSupported={ttsSupported}
                      showTimestamps={preferences.showTimestamps}
                      onCopy={handleCopyText}
                      onSpeak={speakText}
                      onRegenerate={handleRegenerate}
                      onEditResend={handleEditResend}
                      onSaveMemory={(content) => handleAddMemory(content, 'fact')}
                      onRunPython={handleRunPythonFromChat}
                    />
                  ))}
                  <div ref={messagesEndRef} />
                </div>
              )}
            </div>

            {/* Bottom Message Composer */}
            <div className="shrink-0 bg-[var(--bg-canvas)] px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 sm:pb-6">
              <div className={`mx-auto w-full ${chatWidthClass}`}>
                {/* Inline URL Research Fetcher */}
                {showUrlBar && (
                  <form
                    onSubmit={handleFetchUrl}
                    className="sv-fade-in mb-2.5 flex items-center gap-2 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2"
                  >
                    <Link2 className="h-4 w-4 shrink-0 text-[var(--accent-gold)]" />
                    <input
                      type="text"
                      autoFocus
                      value={urlInput}
                      onChange={(e) => setUrlInput(e.target.value)}
                      placeholder="Paste a public webpage URL to read, summarize, or compare..."
                      className="min-w-0 flex-1 bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={fetchingUrl || !urlInput.trim()}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[var(--accent-gold)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-gold-text)] disabled:opacity-50 whitespace-nowrap"
                    >
                      {fetchingUrl && <Loader2 className="h-3 w-3 animate-spin" />}
                      Fetch
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowUrlBar(false)}
                      className="cursor-pointer p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      aria-label="Close URL bar"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </form>
                )}

                {/* Pending Web Pages Strip */}
                {pendingWebPages.length > 0 && (
                  <div className="mb-2.5 flex flex-wrap items-center gap-2">
                    {pendingWebPages.map((page) => (
                      <div
                        key={page.url}
                        className="flex items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--accent-gold-soft)] py-1.5 pr-2 pl-2.5 text-xs"
                      >
                        <Globe className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" />
                        <span className="max-w-[180px] truncate text-[var(--text-primary)]">
                          {page.title}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setPendingWebPages((prev) => prev.filter((p) => p.url !== page.url))
                          }
                          className="cursor-pointer rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                          aria-label={`Remove ${page.title}`}
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Pending Attachments Strip */}
                {(pendingAttachments.length > 0 || uploadingFile) && (
                  <div className="mb-2.5 flex flex-wrap items-center gap-2">
                    {pendingAttachments.map((att) => (
                      <div
                        key={att.id}
                        className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-1.5 pr-2 pl-2.5 text-xs"
                      >
                        {att.kind === 'image' && att.dataBase64 ? (
                          <img
                            src={`data:${att.mimeType};base64,${att.dataBase64}`}
                            alt={att.name}
                            className="h-7 w-7 rounded-md object-cover"
                          />
                        ) : att.name.endsWith('.xlsx') || att.name.endsWith('.xls') || att.name.endsWith('.csv') ? (
                          <FileSpreadsheet className="h-4 w-4 text-[var(--accent-gold)]" />
                        ) : (
                          <FileText className="h-4 w-4 text-[var(--accent-gold)]" />
                        )}
                        <span className="max-w-[150px] truncate text-[var(--text-primary)]">
                          {att.name}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setPendingAttachments((prev) => prev.filter((item) => item.id !== att.id))
                          }
                          className="cursor-pointer rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
                          aria-label={`Remove ${att.name}`}
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                    {uploadingFile && (
                      <div className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-secondary)]">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent-gold)]" />
                        Processing file...
                      </div>
                    )}
                  </div>
                )}

                {/* Rounded Composer Card */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSend();
                  }}
                  className="rounded-[22px] border border-[var(--border-strong)] bg-[var(--bg-composer)] p-2.5 shadow-[var(--shadow-composer)] transition-colors focus-within:border-[var(--accent-gold)]"
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept={ACCEPTED_FILE_TYPES}
                    onChange={(e) => e.target.files && processFiles(e.target.files)}
                    className="hidden"
                  />

                  <textarea
                    ref={textareaRef}
                    rows={1}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (preferences.enterToSend) {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          handleSend();
                        }
                      } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                        e.preventDefault();
                        handleSend();
                      }
                    }}
                    placeholder={
                      isListening
                        ? 'Listening... speak your message now'
                        : 'Ask SV AI anything, paste a URL to research, or attach a file...'
                    }
                    className="max-h-44 w-full resize-none bg-transparent px-3 py-2 text-[0.95rem] leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                  />

                  <div className="mt-1 flex items-center justify-between gap-2 px-1">
                    <div className="flex flex-wrap items-center gap-0.5 sm:gap-1">
                      <button
                        type="button"
                        disabled={uploadingFile}
                        onClick={() => fileInputRef.current?.click()}
                        title="Attach PDF, DOCX, TXT, CSV, XLSX, or Image"
                        aria-label="Attach file"
                        className="flex h-10 min-w-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--accent-gold)] disabled:opacity-40 whitespace-nowrap"
                      >
                        <Paperclip className="h-4 w-4" />
                        <span className="hidden sm:inline">Attach</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowUrlBar((prev) => !prev)}
                        title="Fetch and summarize a public webpage URL"
                        aria-label="Fetch webpage URL"
                        aria-pressed={showUrlBar}
                        className={`flex h-10 min-w-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          showUrlBar || pendingWebPages.length > 0
                            ? 'bg-[var(--accent-gold-soft)] text-[var(--accent-gold)] border border-[var(--border-strong)]'
                            : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <Link2 className="h-4 w-4" />
                        <span className="hidden sm:inline">URL</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setWebSearchEnabled((prev) => !prev)}
                        title="Toggle Google Search grounding"
                        aria-label="Toggle web search"
                        aria-pressed={webSearchEnabled}
                        className={`flex h-10 min-w-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          webSearchEnabled
                            ? 'bg-[var(--accent-gold-soft)] text-[var(--accent-gold)] border border-[var(--border-strong)]'
                            : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <Globe className="h-4 w-4" />
                        <span className="hidden sm:inline">Search</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleToggleVoiceInput}
                        title={isListening ? 'Stop voice input' : 'Start voice input'}
                        aria-label={isListening ? 'Stop voice input' : 'Start voice input'}
                        aria-pressed={isListening}
                        className={`flex h-10 min-w-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          isListening
                            ? 'bg-[var(--danger-soft)] text-[var(--danger)] border border-[var(--danger)]/40'
                            : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--accent-gold)]'
                        }`}
                      >
                        {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                        <span className="hidden sm:inline">{isListening ? 'Stop' : 'Voice'}</span>
                      </button>
                    </div>

                    {isStreaming ? (
                      <button
                        type="button"
                        onClick={handleStopGenerating}
                        aria-label="Stop generating"
                        title="Stop generating"
                        className="sv-gold-btn flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full"
                      >
                        <Square className="h-3.5 w-3.5 fill-current" />
                      </button>
                    ) : (
                      <button
                        type="submit"
                        disabled={
                          (!input.trim() &&
                            pendingAttachments.length === 0 &&
                            pendingWebPages.length === 0) ||
                          uploadingFile
                        }
                        aria-label="Send message"
                        title={preferences.enterToSend ? 'Send message (Enter)' : 'Send message (Ctrl/Cmd+Enter)'}
                        className="sv-gold-btn flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full disabled:cursor-not-allowed disabled:opacity-35"
                      >
                        <ArrowUp className="h-5 w-5" strokeWidth={2.2} />
                      </button>
                    )}
                  </div>
                </form>

                {/* Mobile compact reasoning mode switch + description */}
                <div className="mt-2.5 flex flex-col items-center gap-1 lg:hidden">
                  <div
                    role="tablist"
                    aria-label="AI response mode"
                    className="flex items-center gap-0.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5"
                  >
                    {REASONING_MODES.map((m) => {
                      const active = reasoningMode === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setReasoningMode(m.id)}
                          className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                            active
                              ? 'sv-gold-btn font-semibold'
                              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {m.label}
                        </button>
                      );
                    })}
                  </div>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    {REASONING_MODES.find((m) => m.id === reasoningMode)?.shortDesc}
                  </span>
                </div>

                <p className="mt-2 text-center text-[11px] text-[var(--text-muted)]">
                  {preferences.enterToSend
                    ? 'Enter to send · Shift + Enter for new line'
                    : 'Ctrl/Cmd + Enter to send · Enter for new line'}{' '}
                  · Verify important facts and calculations.
                </p>
              </div>
            </div>
          </div>
        )}
      </main>

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={handleAuthenticated}
      />

      <MobileQrModal isOpen={mobileQrOpen} onClose={() => setMobileQrOpen(false)} />

      {showStartupScreen && <StartupNamamScreen onComplete={handleStartupComplete} />}
    </div>
  );
}

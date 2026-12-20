import { useEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  ArrowLeft,
  ArrowUp,
  BookmarkCheck,
  Check,
  Compass,
  GitCompareArrows,
  History,
  ListChecks,
  Loader2,
  MessageSquare,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import type {
  FutureActionPlan,
  FutureMirrorConversation,
  FutureMirrorMessage,
  FutureScenario,
  UserProfile,
} from '../types.ts';
import {
  deleteFutureConversationApi,
  generateFutureActionPlanApi,
  generateFutureRecommendationApi,
  generateFutureScenariosApi,
  listFutureConversationsApi,
  saveFutureConversationApi,
  streamFutureMirrorChatApi,
} from '../lib/futureMirrorApi.ts';
import {
  loadGuestFutureConversations,
  saveGuestFutureConversations,
} from '../lib/localHistory.ts';
import { FutureScenarioCards } from './future-mirror/FutureScenarioCards.tsx';
import { FutureComparePanel } from './future-mirror/FutureComparePanel.tsx';
import { FutureActionPlanPanel } from './future-mirror/FutureActionPlanPanel.tsx';
import { FutureTrackerPanel } from './future-mirror/FutureTrackerPanel.tsx';

type MirrorTab = 'chat' | 'compare' | 'plan' | 'tracker';

interface FutureMirrorViewProps {
  user: UserProfile | null;
  enterToSend?: boolean;
  onBackToNormalChat: () => void;
  onOpenAuth: () => void;
}

const WELCOME_SUGGESTIONS = [
  'What could my career look like in five years?',
  'Should I choose a job or higher studies?',
  'What happens if I start a business?',
  'How can I achieve my biggest goal?',
  'Help me make a better life decision.',
  'What should I start doing today for a better future?',
];

function createId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function makeTitleFromPrompt(prompt: string): string {
  const clean = prompt.trim().replace(/\s+/g, ' ');
  return clean.length > 48 ? `${clean.slice(0, 48)}…` : clean || 'Future Exploration';
}

export function FutureMirrorView({
  user,
  enterToSend = true,
  onBackToNormalChat,
  onOpenAuth,
}: FutureMirrorViewProps) {
  const [conversations, setConversations] = useState<FutureMirrorConversation[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<MirrorTab>('chat');
  const [historyOpenMobile, setHistoryOpenMobile] = useState(false);

  const [input, setInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [isStreaming, setIsStreaming] = useState(false);
  const [isGeneratingScenarios, setIsGeneratingScenarios] = useState(false);
  const [isGeneratingPlan, setIsGeneratingPlan] = useState(false);
  const [loadingRecId, setLoadingRecId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const userIdRef = useRef<string | null>(user?.id ?? null);

  const showBanner = (kind: 'ok' | 'err', text: string) => {
    setBanner({ kind, text });
    window.setTimeout(() => {
      setBanner((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  };

  // Load isolated Future Mirror conversations (server for signed-in users, separate localStorage for guests)
  useEffect(() => {
    let cancelled = false;
    userIdRef.current = user?.id ?? null;
    setLoadingHistory(true);
    setActiveId(null);

    if (user) {
      listFutureConversationsApi()
        .then((list) => {
          if (cancelled) return;
          setConversations(list);
          setLoadingHistory(false);
        })
        .catch((err) => {
          if (cancelled) return;
          showBanner('err', (err as Error).message || 'Could not load saved Future Mirror history.');
          setConversations([]);
          setLoadingHistory(false);
        });
    } else {
      const local = loadGuestFutureConversations();
      setConversations(local);
      setLoadingHistory(false);
    }

    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  // Keep guest Future Mirror history synced strictly in its own localStorage key
  useEffect(() => {
    if (!user && !loadingHistory) {
      saveGuestFutureConversations(conversations);
    }
  }, [conversations, user, loadingHistory]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeId) || null,
    [conversations, activeId]
  );

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        (c.decisionTopic || '').toLowerCase().includes(q) ||
        c.messages.some((m) => m.content.toLowerCase().includes(q))
    );
  }, [conversations, searchQuery]);

  useEffect(() => {
    if (activeTab === 'chat' && activeConversation) {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [activeConversation?.messages.length, isStreaming, activeTab]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const persistConversation = async (conv: FutureMirrorConversation) => {
    if (!userIdRef.current) return;
    try {
      await saveFutureConversationApi(conv);
    } catch (err) {
      showBanner('err', `Could not save to account: ${(err as Error).message}`);
    }
  };

  const upsertLocalAndPersist = (next: FutureMirrorConversation) => {
    setConversations((prev) => {
      const exists = prev.some((c) => c.id === next.id);
      const updated = exists
        ? prev.map((c) => (c.id === next.id ? next : c))
        : [next, ...prev];
      return updated.sort(
        (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      );
    });
    void persistConversation(next);
  };

  const handleNewFutureChat = () => {
    abortRef.current?.abort();
    setIsStreaming(false);
    setActiveId(null);
    setActiveTab('chat');
    setInput('');
    setHistoryOpenMobile(false);
  };

  const handleStop = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
  };

  const handleSendMessage = async (rawPrompt?: string) => {
    const prompt = (rawPrompt ?? input).trim();
    if (!prompt || isStreaming) return;

    const now = new Date().toISOString();
    const userMsg: FutureMirrorMessage = {
      id: createId('fm-u'),
      role: 'user',
      content: prompt,
      createdAt: now,
    };
    const assistantMsgId = createId('fm-a');
    const placeholderMsg: FutureMirrorMessage = {
      id: assistantMsgId,
      role: 'assistant',
      content: '',
      createdAt: now,
    };

    const convId = activeConversation?.id || createId('fm-conv');
    const baseConv: FutureMirrorConversation = activeConversation
      ? {
          ...activeConversation,
          decisionTopic: activeConversation.decisionTopic || prompt.slice(0, 220),
          updatedAt: now,
          messages: [...activeConversation.messages, userMsg, placeholderMsg],
        }
      : {
          id: convId,
          title: makeTitleFromPrompt(prompt),
          decisionTopic: prompt.slice(0, 220),
          createdAt: now,
          updatedAt: now,
          messages: [userMsg, placeholderMsg],
        };

    setInput('');
    setActiveTab('chat');
    setActiveId(convId);
    setConversations((prev) => {
      const exists = prev.some((c) => c.id === convId);
      return exists ? prev.map((c) => (c.id === convId ? baseConv : c)) : [baseConv, ...prev];
    });

    await streamReply(baseConv, assistantMsgId);
  };

  const streamReply = async (baseConv: FutureMirrorConversation, assistantMsgId: string) => {
    const controller = new AbortController();
    abortRef.current = controller;
    setIsStreaming(true);

    const requestMessages = baseConv.messages.filter(
      (m) => m.id !== assistantMsgId && (m.content.trim().length > 0 || m.role === 'user')
    );
    const priorDecisionSummaries = conversations
      .filter((c) => c.id !== baseConv.id)
      .slice(0, 8)
      .map((c) => ({
        title: c.title,
        decisionTopic: c.decisionTopic,
        status: c.trackerStatus,
      }));

    let accumulated = '';
    try {
      await streamFutureMirrorChatApi({
        messages: requestMessages,
        priorDecisionSummaries,
        signal: controller.signal,
        onDelta: (delta) => {
          accumulated += delta;
          setConversations((prev) =>
            prev.map((c) =>
              c.id === baseConv.id
                ? {
                    ...c,
                    updatedAt: new Date().toISOString(),
                    messages: c.messages.map((m) =>
                      m.id === assistantMsgId ? { ...m, content: accumulated, error: undefined } : m
                    ),
                  }
                : c
            )
          );
        },
      });

      const finalConv: FutureMirrorConversation = {
        ...baseConv,
        updatedAt: new Date().toISOString(),
        messages: baseConv.messages.map((m) =>
          m.id === assistantMsgId ? { ...m, content: accumulated || '(Stopped)', error: undefined } : m
        ),
      };
      upsertLocalAndPersist(finalConv);
    } catch (err) {
      if (controller.signal.aborted) {
        const stoppedConv: FutureMirrorConversation = {
          ...baseConv,
          updatedAt: new Date().toISOString(),
          messages: baseConv.messages.map((m) =>
            m.id === assistantMsgId
              ? { ...m, content: accumulated || 'Generation stopped.' }
              : m
          ),
        };
        upsertLocalAndPersist(stoppedConv);
      } else {
        const msg = (err as Error).message || 'Could not reach SV Future Mirror AI.';
        const erroredConv: FutureMirrorConversation = {
          ...baseConv,
          updatedAt: new Date().toISOString(),
          messages: baseConv.messages.map((m) =>
            m.id === assistantMsgId ? { ...m, content: accumulated, error: msg } : m
          ),
        };
        upsertLocalAndPersist(erroredConv);
        showBanner('err', msg);
      }
    } finally {
      abortRef.current = null;
      setIsStreaming(false);
    }
  };

  const handleRetryMessage = async (failedMsgId: string) => {
    if (!activeConversation || isStreaming) return;
    const idx = activeConversation.messages.findIndex((m) => m.id === failedMsgId);
    if (idx <= 0) return;
    const updatedMessages = activeConversation.messages.slice(0, idx + 1).map((m) =>
      m.id === failedMsgId ? { ...m, content: '', error: undefined } : m
    );
    const retryConv: FutureMirrorConversation = {
      ...activeConversation,
      messages: updatedMessages,
      updatedAt: new Date().toISOString(),
    };
    setConversations((prev) => prev.map((c) => (c.id === retryConv.id ? retryConv : c)));
    await streamReply(retryConv, failedMsgId);
  };

  const handleExploreScenarios = async () => {
    if (isGeneratingScenarios || isStreaming) return;
    const topic = (
      activeConversation?.decisionTopic ||
      activeConversation?.messages.find((m) => m.role === 'user')?.content ||
      input
    ).trim();

    if (topic.length < 4) {
      showBanner('err', 'First tell SV Future Mirror about your goal or decision.');
      return;
    }

    setIsGeneratingScenarios(true);
    try {
      const result = await generateFutureScenariosApi({
        decisionTopic: topic,
        messages: activeConversation?.messages.filter((m) => !m.error),
      });

      const now = new Date().toISOString();
      const scenarioMsg: FutureMirrorMessage = {
        id: createId('fm-sc'),
        role: 'assistant',
        content: `Here are three possible futures for **${result.decisionTopic}**: Best Possible, Most Likely, and Risk Future. Use **Compare My Futures** to examine trade-offs side by side, or choose any card to **Build My Action Plan**.`,
        createdAt: now,
        scenarios: result.scenarios,
        decisionTopic: result.decisionTopic,
      };

      const convId = activeConversation?.id || createId('fm-conv');
      const updatedConv: FutureMirrorConversation = activeConversation
        ? {
            ...activeConversation,
            decisionTopic: result.decisionTopic,
            scenarios: result.scenarios,
            scenariosGeneratedAt: now,
            messages: [...activeConversation.messages, scenarioMsg],
            updatedAt: now,
          }
        : {
            id: convId,
            title: makeTitleFromPrompt(result.decisionTopic),
            decisionTopic: result.decisionTopic,
            createdAt: now,
            updatedAt: now,
            messages: [
              { id: createId('fm-u'), role: 'user', content: topic, createdAt: now },
              scenarioMsg,
            ],
            scenarios: result.scenarios,
            scenariosGeneratedAt: now,
          };

      setActiveId(convId);
      setInput('');
      upsertLocalAndPersist(updatedConv);
      showBanner('ok', 'Three future scenarios generated.');
    } catch (err) {
      showBanner('err', (err as Error).message || 'Unable to generate future scenarios.');
    } finally {
      setIsGeneratingScenarios(false);
    }
  };

  const handleBuildActionPlan = async (scenario: FutureScenario) => {
    if (!activeConversation || isGeneratingPlan) return;
    setIsGeneratingPlan(true);
    try {
      const plan = await generateFutureActionPlanApi({
        decisionTopic: activeConversation.decisionTopic || activeConversation.title,
        scenario,
        scenarioKind: scenario.kind,
        messages: activeConversation.messages.filter((m) => !m.error),
      });
      const updatedConv: FutureMirrorConversation = {
        ...activeConversation,
        selectedScenarioKind: scenario.kind,
        actionPlan: plan,
        savedToTracker: true,
        trackerStatus: activeConversation.trackerStatus || 'in-progress',
        updatedAt: new Date().toISOString(),
      };
      upsertLocalAndPersist(updatedConv);
      setActiveTab('plan');
      showBanner('ok', `Action plan built for "${scenario.title}".`);
    } catch (err) {
      showBanner('err', (err as Error).message || 'Unable to build action plan.');
    } finally {
      setIsGeneratingPlan(false);
    }
  };

  const handleUpdateActionPlan = (plan: FutureActionPlan) => {
    if (!activeConversation) return;
    const total = plan.tasks.length;
    const done = plan.tasks.filter((t) => t.completed).length;
    const pct = total > 0 ? Math.round((done / total) * 100) : activeConversation.progressPercent || 0;
    const updatedConv: FutureMirrorConversation = {
      ...activeConversation,
      actionPlan: plan,
      progressPercent: pct,
      savedToTracker: true,
      updatedAt: new Date().toISOString(),
    };
    upsertLocalAndPersist(updatedConv);
  };

  const handleSaveDecisionToTracker = () => {
    if (!activeConversation) return;
    const updatedConv: FutureMirrorConversation = {
      ...activeConversation,
      savedToTracker: true,
      trackerStatus: activeConversation.trackerStatus || 'exploring',
      updatedAt: new Date().toISOString(),
    };
    upsertLocalAndPersist(updatedConv);
    showBanner('ok', 'Decision saved to My Future Tracker.');
  };

  const handleRequestRecommendation = async (conv: FutureMirrorConversation) => {
    setLoadingRecId(conv.id);
    try {
      const selectedScenario =
        conv.scenarios?.find((s) => s.kind === conv.selectedScenarioKind) || conv.scenarios?.[1] || conv.scenarios?.[0];
      const rec = await generateFutureRecommendationApi({
        decisionTopic: conv.decisionTopic || conv.title,
        selectedScenario,
        actionPlan: conv.actionPlan,
        progressPercent: conv.progressPercent ?? 0,
        trackerStatus: conv.trackerStatus || 'exploring',
        progressEntries: conv.progressEntries || [],
      });
      const updatedConv: FutureMirrorConversation = {
        ...conv,
        recommendation: rec,
        recommendationUpdatedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      upsertLocalAndPersist(updatedConv);
      showBanner('ok', 'Updated recommendations generated.');
    } catch (err) {
      showBanner('err', (err as Error).message || 'Unable to generate recommendations.');
    } finally {
      setLoadingRecId(null);
    }
  };

  const handleRenameConversation = (id: string, title: string) => {
    const target = conversations.find((c) => c.id === id);
    if (!target || !title.trim()) return;
    upsertLocalAndPersist({
      ...target,
      title: title.trim().slice(0, 120),
      updatedAt: new Date().toISOString(),
    });
  };

  const handleDeleteConversation = async (id: string) => {
    setConversations((prev) => prev.filter((c) => c.id !== id));
    if (activeId === id) setActiveId(null);
    if (user) {
      try {
        await deleteFutureConversationApi(id);
      } catch (err) {
        showBanner('err', (err as Error).message || 'Could not delete from account.');
      }
    }
  };

  const trackedCount = conversations.filter(
    (c) => c.savedToTracker || (c.scenarios && c.scenarios.length > 0) || c.actionPlan
  ).length;

  const renderHistoryRail = () => (
    <div className="flex h-full w-[min(272px,86vw)] flex-col border-r border-[var(--border-subtle)] bg-[#0b0b0e] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] xl:w-[260px] xl:pt-0 xl:pb-0">
      <div className="space-y-2.5 border-b border-[var(--border-subtle)] p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Compass className="h-4 w-4 text-[var(--accent-gold)]" />
            <span className="font-[var(--font-display)] text-sm font-semibold tracking-wide text-[var(--accent-gold)]">
              Future History
            </span>
          </div>
          <button
            type="button"
            onClick={() => setHistoryOpenMobile(false)}
            className="cursor-pointer rounded-lg p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] xl:hidden"
            aria-label="Close future history"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={handleNewFutureChat}
          className="sv-gold-btn flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold"
        >
          <Plus className="h-3.5 w-3.5" />
          New Future Chat
        </button>

        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search future chats..."
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-1.5 pr-7 pl-8 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)] focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer text-[var(--text-muted)]"
              aria-label="Clear search"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 space-y-1 overflow-y-auto p-2">
        {loadingHistory ? (
          <div className="flex items-center justify-center gap-2 py-10 text-xs text-[var(--text-muted)]">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Loading history...
          </div>
        ) : filteredConversations.length === 0 ? (
          <div className="px-3 py-10 text-center text-xs text-[var(--text-muted)]">
            {searchQuery
              ? 'No matching future conversations.'
              : 'Your SV Future Mirror conversations appear here, separate from Normal Chat.'}
          </div>
        ) : (
          filteredConversations.map((conv) => {
            const isActive = conv.id === activeId;
            const isEditing = editingId === conv.id;
            const isDeleting = confirmDeleteId === conv.id;
            return (
              <div
                key={conv.id}
                className={`group rounded-xl border transition-colors ${
                  isActive
                    ? 'border-[var(--border-strong)] bg-[var(--accent-gold-soft)]'
                    : 'border-transparent hover:bg-[var(--bg-surface-hover)]'
                }`}
              >
                {isEditing ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleRenameConversation(conv.id, editingTitle);
                      setEditingId(null);
                    }}
                    className="flex items-center gap-1 p-1.5"
                  >
                    <input
                      type="text"
                      autoFocus
                      value={editingTitle}
                      onChange={(e) => setEditingTitle(e.target.value)}
                      className="min-w-0 flex-1 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 text-xs text-[var(--text-primary)] focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="cursor-pointer p-1 text-[var(--accent-gold)]"
                      aria-label="Save title"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="cursor-pointer p-1 text-[var(--text-muted)]"
                      aria-label="Cancel rename"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </form>
                ) : (
                  <div className="flex items-center">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveId(conv.id);
                        setActiveTab('chat');
                        setHistoryOpenMobile(false);
                      }}
                      className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 px-2.5 py-2 text-left text-xs"
                    >
                      <MessageSquare
                        className={`h-3.5 w-3.5 shrink-0 ${
                          isActive ? 'text-[var(--accent-gold)]' : 'text-[var(--text-muted)]'
                        }`}
                      />
                      <span className="truncate text-[var(--text-primary)]">{conv.title}</span>
                      {conv.savedToTracker && (
                        <BookmarkCheck className="h-3 w-3 shrink-0 text-[var(--accent-gold)]" />
                      )}
                    </button>

                    <div
                      className={`flex shrink-0 items-center pr-1 ${
                        isDeleting
                          ? 'opacity-100'
                          : 'opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100'
                      }`}
                    >
                      {isDeleting ? (
                        <div className="flex items-center gap-1 rounded-md border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-1.5 py-0.5 text-[10px]">
                          <button
                            type="button"
                            onClick={() => {
                              void handleDeleteConversation(conv.id);
                              setConfirmDeleteId(null);
                            }}
                            className="cursor-pointer font-semibold text-[var(--danger)]"
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="cursor-pointer text-[var(--text-muted)]"
                          >
                            No
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(conv.id);
                              setEditingTitle(conv.title);
                              setConfirmDeleteId(null);
                            }}
                            aria-label="Rename future chat"
                            className="cursor-pointer rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(conv.id)}
                            aria-label="Delete future chat"
                            className="cursor-pointer rounded p-1 text-[var(--text-muted)] hover:text-[var(--danger)]"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Honest storage note */}
      <div className="border-t border-[var(--border-subtle)] p-3 text-[11px] leading-relaxed text-[var(--text-muted)]">
        {user ? (
          <span>Saved to your SV AI server account (separate from Normal Chat).</span>
        ) : (
          <div className="space-y-1.5">
            <span>Saved locally in this browser only.</span>
            <button
              type="button"
              onClick={onOpenAuth}
              className="block cursor-pointer font-medium text-[var(--accent-gold)] hover:underline"
            >
              Sign in to sync to account
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="sv-fade-in flex h-full min-h-0 w-full overflow-hidden bg-[var(--bg-canvas)]">
      {/* Desktop Future Mirror History Rail */}
      <div className="hidden h-full shrink-0 xl:block">{renderHistoryRail()}</div>

      {/* Mobile/Tablet Future Mirror History Drawer */}
      {historyOpenMobile && (
        <div className="fixed inset-0 z-50 flex xl:hidden">
          <button
            type="button"
            onClick={() => setHistoryOpenMobile(false)}
            className="absolute inset-0 cursor-pointer bg-black/70"
            aria-label="Close history overlay"
          />
          <div className="relative z-10 h-full">{renderHistoryRail()}</div>
        </div>
      )}

      {/* Main Future Mirror Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar with Tabs */}
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[#0b0b0e] px-3 py-2.5 sm:px-5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onBackToNormalChat}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1.5 text-xs text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--accent-gold)]"
              title="Return to Normal Chat"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Normal Chat</span>
            </button>
            <button
              type="button"
              onClick={() => setHistoryOpenMobile(true)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--accent-gold)] xl:hidden"
            >
              <History className="h-3.5 w-3.5" />
              History
            </button>
            <div className="hidden items-center gap-1.5 pl-1 sm:flex">
              <Sparkles className="h-4 w-4 text-[var(--accent-gold)]" />
              <span className="font-[var(--font-display)] text-sm font-semibold tracking-wider text-[var(--accent-gold)]">
                SV FUTURE MIRROR
              </span>
            </div>
          </div>

          <div className="flex w-full max-w-full min-w-0 items-center gap-1 overflow-x-auto pb-0.5 lg:w-auto lg:pb-0">
            {[
              { id: 'chat' as MirrorTab, label: 'Chat', icon: MessageSquare },
              {
                id: 'compare' as MirrorTab,
                label: 'Compare My Futures',
                icon: GitCompareArrows,
              },
              { id: 'plan' as MirrorTab, label: 'Action Plan', icon: ListChecks },
              {
                id: 'tracker' as MirrorTab,
                label: trackedCount > 0 ? `My Future Tracker (${trackedCount})` : 'My Future Tracker',
                icon: BookmarkCheck,
              },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                    active
                      ? 'border-[var(--border-strong)] bg-[var(--accent-gold-soft)] text-[var(--accent-gold)]'
                      : 'border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </header>

        {/* Inline Status Banner */}
        {banner && (
          <div
            className={`flex items-center justify-between gap-2 border-b px-4 py-2 text-xs ${
              banner.kind === 'err'
                ? 'border-[var(--danger)]/30 bg-[var(--danger-soft)] text-[#f1b4b4]'
                : 'border-[var(--border-strong)]/40 bg-[var(--accent-gold-soft)] text-[var(--accent-gold)]'
            }`}
          >
            <span>{banner.text}</span>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="cursor-pointer opacity-70 hover:opacity-100"
              aria-label="Dismiss message"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Active Panel */}
        {activeTab === 'compare' ? (
          <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-8">
            <div className="mx-auto max-w-6xl">
              <FutureComparePanel
                decisionTopic={activeConversation?.decisionTopic}
                scenarios={activeConversation?.scenarios || []}
                isGeneratingPlan={isGeneratingPlan}
                onBuildActionPlan={(s) => void handleBuildActionPlan(s)}
                onGenerateScenarios={() => {
                  setActiveTab('chat');
                  void handleExploreScenarios();
                }}
              />
            </div>
          </div>
        ) : activeTab === 'plan' ? (
          <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-8">
            <div className="mx-auto max-w-5xl">
              <FutureActionPlanPanel
                decisionTopic={activeConversation?.decisionTopic}
                scenarios={activeConversation?.scenarios || []}
                actionPlan={activeConversation?.actionPlan}
                isGeneratingPlan={isGeneratingPlan}
                onBuildActionPlan={(s) => void handleBuildActionPlan(s)}
                onUpdateActionPlan={handleUpdateActionPlan}
                onSaveToTracker={handleSaveDecisionToTracker}
              />
            </div>
          </div>
        ) : activeTab === 'tracker' ? (
          <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-8">
            <div className="mx-auto max-w-6xl">
              <FutureTrackerPanel
                conversations={conversations}
                activeConversationId={activeId}
                onOpenDecision={(id) => {
                  setActiveId(id);
                  setActiveTab('chat');
                }}
                onUpdateConversation={upsertLocalAndPersist}
                onDeleteConversation={(id) => void handleDeleteConversation(id)}
                onRequestRecommendation={handleRequestRecommendation}
                loadingRecId={loadingRecId}
              />
            </div>
          </div>
        ) : (
          /* CHAT TAB */
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-8">
              {!activeConversation || activeConversation.messages.length === 0 ? (
                /* Welcome Screen */
                <div className="mx-auto flex min-h-full max-w-4xl flex-col items-center justify-center py-6 text-center">
                  <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-[var(--border-strong)] bg-gradient-to-br from-[#231b0b] to-[#0d0d10]">
                    <Compass className="h-8 w-8 text-[var(--accent-gold)]" />
                  </div>
                  <h1 className="font-[var(--font-display)] text-3xl font-semibold tracking-wider text-[var(--accent-gold)] sm:text-5xl">
                    SV FUTURE MIRROR
                  </h1>
                  <p className="mt-2.5 text-sm font-medium tracking-wide text-[#e5c678] sm:text-base">
                    &ldquo;Your Future. Your Decisions. Your Possibilities.&rdquo;
                  </p>
                  <p className="mt-2 max-w-xl text-sm leading-relaxed text-[var(--text-secondary)]">
                    Explore possible futures, understand your choices and prepare for what comes next.
                  </p>

                  {/* 6 Required Example Suggestions */}
                  <div className="mt-8 grid w-full gap-3 text-left sm:grid-cols-2 lg:grid-cols-3">
                    {WELCOME_SUGGESTIONS.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        disabled={isStreaming}
                        onClick={() => void handleSendMessage(prompt)}
                        className="sv-card-hover flex cursor-pointer items-start gap-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-left transition-colors hover:border-[var(--border-strong)] disabled:opacity-50"
                      >
                        <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-gold)]" />
                        <span className="text-xs leading-relaxed font-medium text-[var(--text-primary)]">
                          {prompt}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                /* Conversation Thread */
                <div className="mx-auto max-w-4xl space-y-6 pb-6">
                  {activeConversation.messages.map((msg) => (
                    <div key={msg.id} className="space-y-4">
                      <div
                        className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`max-w-[92%] rounded-2xl px-4 py-3 sm:max-w-[82%] ${
                            msg.role === 'user'
                              ? 'border border-[var(--border-strong)]/60 bg-[#1c170d] text-[var(--text-primary)]'
                              : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                          }`}
                        >
                          <div className="mb-1 flex items-center justify-between gap-4 text-[11px] text-[var(--text-muted)]">
                            <span className="font-medium text-[var(--accent-gold)]">
                              {msg.role === 'user' ? 'You' : 'SV Future Mirror'}
                            </span>
                            <span className="tabular-nums">
                              {new Date(msg.createdAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>

                          {msg.error ? (
                            <div className="space-y-2 text-xs text-[#f1b4b4]">
                              <p>{msg.error}</p>
                              <button
                                type="button"
                                onClick={() => void handleRetryMessage(msg.id)}
                                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--accent-gold-soft)] px-2.5 py-1 text-xs font-medium text-[var(--accent-gold)]"
                              >
                                <RotateCcw className="h-3 w-3" />
                                Retry
                              </button>
                            </div>
                          ) : msg.content ? (
                            <div className="sv-prose sv-markdown text-sm leading-relaxed">
                              <ReactMarkdown
                                remarkPlugins={[remarkGfm]}
                                components={{
                                  table({ children }) {
                                    return (
                                      <div className="my-3 w-full overflow-x-auto rounded-xl border border-[var(--border-subtle)]">
                                        <table>{children}</table>
                                      </div>
                                    );
                                  },
                                }}
                              >
                                {msg.content}
                              </ReactMarkdown>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2 py-1 text-xs text-[var(--text-muted)]">
                              <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent-gold)]" />
                              Reflecting on your future...
                            </div>
                          )}
                        </div>
                      </div>

                      {msg.scenarios && msg.scenarios.length > 0 && (
                        <FutureScenarioCards
                          scenarios={msg.scenarios}
                          selectedKind={activeConversation.selectedScenarioKind}
                          savedToTracker={activeConversation.savedToTracker}
                          isGeneratingPlan={isGeneratingPlan}
                          onBuildActionPlan={(s) => void handleBuildActionPlan(s)}
                          onCompare={() => setActiveTab('compare')}
                          onSaveDecision={handleSaveDecisionToTracker}
                        />
                      )}
                    </div>
                  ))}
                  <div ref={scrollEndRef} />
                </div>
              )}
            </div>

            {/* Composer */}
            <div className="shrink-0 border-t border-[var(--border-subtle)] bg-[#0b0b0e] px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 sm:pb-3">
              <div className="mx-auto max-w-4xl space-y-2">
                {activeConversation && activeConversation.messages.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={isGeneratingScenarios || isStreaming}
                      onClick={() => void handleExploreScenarios()}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--accent-gold-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-gold)] transition-colors hover:bg-[var(--accent-gold)] hover:text-black disabled:opacity-45"
                    >
                      {isGeneratingScenarios ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Compass className="h-3.5 w-3.5" />
                      )}
                      {isGeneratingScenarios ? 'Exploring 3 Futures...' : 'Explore 3 Futures (Best / Likely / Risk)'}
                    </button>
                    {activeConversation.scenarios && activeConversation.scenarios.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setActiveTab('compare')}
                        className="inline-flex cursor-pointer items-center gap-1 text-xs text-[var(--text-secondary)] hover:text-[var(--accent-gold)]"
                      >
                        <GitCompareArrows className="h-3.5 w-3.5" />
                        Compare My Futures
                      </button>
                    )}
                  </div>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleSendMessage();
                  }}
                  className="flex items-end gap-2 rounded-2xl border border-[var(--border-strong)]/70 bg-[var(--bg-surface)] px-3 py-2.5 focus-within:border-[var(--accent-gold)]"
                >
                  <textarea
                    rows={1}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (enterToSend) {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          void handleSendMessage();
                        }
                      } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                        e.preventDefault();
                        void handleSendMessage();
                      }
                    }}
                    placeholder="Talk about your future..."
                    aria-label="Talk about your future"
                    className="max-h-36 min-h-[38px] flex-1 resize-none bg-transparent px-1 py-1.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                  />
                  {isStreaming ? (
                    <button
                      type="button"
                      onClick={handleStop}
                      aria-label="Stop generation"
                      className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-strong)] bg-[var(--accent-gold-soft)] text-[var(--accent-gold)]"
                    >
                      <Square className="h-4 w-4 fill-current" />
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={!input.trim()}
                      aria-label="Send message"
                      className="sv-gold-btn flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl disabled:opacity-40"
                    >
                      <ArrowUp className="h-4.5 w-4.5" strokeWidth={2.25} />
                    </button>
                  )}
                </form>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

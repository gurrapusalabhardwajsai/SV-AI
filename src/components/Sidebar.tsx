import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Blocks,
  Bookmark,
  Check,
  Compass,
  Info,
  LogIn,
  LogOut,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Pin,
  Plus,
  Search,
  Settings,
  TerminalSquare,
  Trash2,
  X,
} from 'lucide-react';
import type { AppView, Conversation, UserProfile } from '../types.ts';
import { BrandMark } from './BrandMark.tsx';

interface SidebarProps {
  conversations: Conversation[];
  activeConversationId: string | null;
  activeView: AppView;
  user: UserProfile | null;
  guestName: string;
  isOpenMobile: boolean;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  onCloseMobile: () => void;
  onNewChat: () => void;
  onSelectConversation: (id: string) => void;
  onRenameConversation: (id: string, title: string) => void;
  onTogglePinConversation: (id: string) => void;
  onDeleteConversation: (id: string) => void;
  onNavigate: (view: AppView) => void;
  onOpenAuth: () => void;
  onLogout: () => void;
}

function getGroupLabel(iso: string, pinned?: boolean): string {
  if (pinned) return 'Pinned';
  const date = new Date(iso);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 86_400_000;
  const startOfWeek = startOfToday - 86_400_000 * 7;
  const t = date.getTime();
  if (t >= startOfToday) return 'Today';
  if (t >= startOfYesterday) return 'Yesterday';
  if (t >= startOfWeek) return 'Previous 7 days';
  return 'Older';
}

const GROUP_ORDER = ['Pinned', 'Today', 'Yesterday', 'Previous 7 days', 'Older'];

const NAV_ITEMS: Array<{ id: AppView; label: string; icon: typeof Bookmark }> = [
  { id: 'memory', label: 'Memory', icon: Bookmark },
  { id: 'python', label: 'Python Lab', icon: TerminalSquare },
  { id: 'apps', label: 'Connected Apps', icon: Blocks },
  { id: 'settings', label: 'Settings', icon: Settings },
  { id: 'about', label: 'About SV AI', icon: Info },
];

export function Sidebar({
  conversations,
  activeConversationId,
  activeView,
  user,
  guestName,
  isOpenMobile,
  isCollapsed,
  onToggleCollapse,
  onCloseMobile,
  onNewChat,
  onSelectConversation,
  onRenameConversation,
  onTogglePinConversation,
  onDeleteConversation,
  onNavigate,
  onOpenAuth,
  onLogout,
}: SidebarProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpenMobile) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseMobile();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpenMobile, onCloseMobile]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.messages.some((m) => m.content.toLowerCase().includes(q))
    );
  }, [conversations, searchQuery]);

  const grouped = useMemo(() => {
    const buckets: Record<string, Conversation[]> = {};
    for (const c of filtered) {
      const label = getGroupLabel(c.updatedAt, c.pinned);
      if (!buckets[label]) buckets[label] = [];
      buckets[label].push(c);
    }
    return GROUP_ORDER.filter((g) => buckets[g]?.length).map((g) => ({
      label: g,
      items: buckets[g].sort(
        (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      ),
    }));
  }, [filtered]);

  const beginRename = (conv: Conversation) => {
    setEditingId(conv.id);
    setEditingTitle(conv.title);
    setConfirmDeleteId(null);
  };

  const commitRename = () => {
    if (editingId && editingTitle.trim()) {
      onRenameConversation(editingId, editingTitle.trim());
    }
    setEditingId(null);
    setEditingTitle('');
  };

  const displayName = user?.name || guestName || 'Guest User';
  const initials = displayName
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const renderContent = (compact: boolean) => (
    <div
      className={`flex h-full flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)] text-[var(--text-primary)] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] ${
        compact ? 'w-[68px]' : 'w-[min(280px,86vw)] lg:w-[280px]'
      }`}
    >
      {/* Brand header */}
      <div
        className={`flex items-center pt-4 pb-3 ${
          compact ? 'flex-col gap-2.5 px-2' : 'justify-between gap-2 px-4'
        }`}
      >
        <button
          type="button"
          onClick={() => {
            onNavigate('chat');
            onCloseMobile();
          }}
          title="SV AI — Sri Venkateswara Artificial Intelligence"
          className={`flex cursor-pointer items-center gap-2.5 rounded-xl text-left transition-opacity hover:opacity-90 ${
            compact ? 'justify-center' : 'min-w-0'
          }`}
        >
          <BrandMark size={compact ? 'sm' : 'md'} />
          {!compact && (
            <div className="min-w-0">
              <div className="font-[var(--font-display)] text-[17px] leading-tight font-semibold tracking-wider text-[var(--accent-gold)] whitespace-nowrap">
                SV AI
              </div>
              <div className="truncate text-[11px] text-[var(--text-muted)]">
                Sri Venkateswara AI
              </div>
            </div>
          )}
        </button>

        {/* Desktop collapse toggle */}
        <button
          type="button"
          onClick={onToggleCollapse}
          title={compact ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-label={compact ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--accent-gold)] lg:flex"
        >
          {compact ? (
            <PanelLeftOpen className="h-4 w-4" />
          ) : (
            <PanelLeftClose className="h-4 w-4" />
          )}
        </button>

        {/* Mobile close button */}
        <button
          type="button"
          onClick={onCloseMobile}
          className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] lg:hidden"
          aria-label="Close sidebar"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* New Chat & Search */}
      <div className={`space-y-2 pb-3 ${compact ? 'px-2.5' : 'px-3'}`}>
        <button
          type="button"
          onClick={() => {
            onNewChat();
            onCloseMobile();
          }}
          title="New Chat"
          aria-label="New Chat"
          className={`sv-gold-btn flex cursor-pointer items-center justify-center gap-2 rounded-xl font-semibold whitespace-nowrap ${
            compact ? 'mx-auto h-10 w-10' : 'w-full px-4 py-2.5 text-sm'
          }`}
        >
          <Plus className="h-4 w-4 shrink-0" strokeWidth={2.25} />
          {!compact && <span>New Chat</span>}
        </button>

        {compact ? (
          <button
            type="button"
            onClick={() => {
              onToggleCollapse();
              window.setTimeout(() => searchInputRef.current?.focus(), 120);
            }}
            title="Search chats"
            aria-label="Search chats"
            className="mx-auto flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--accent-gold)]"
          >
            <Search className="h-4 w-4" />
          </button>
        ) : (
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search chats..."
              aria-label="Search conversations"
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-2 pr-8 pl-9 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors focus:border-[var(--border-strong)] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}

        {/* Independent Experience Switcher: Normal Chat & SV Future Mirror */}
        <div className="space-y-1 pt-1.5">
          <button
            type="button"
            onClick={() => {
              onNavigate('chat');
              onCloseMobile();
            }}
            title="Normal Chat"
            aria-label="Normal Chat"
            aria-current={activeView === 'chat' ? 'page' : undefined}
            className={`flex cursor-pointer items-center rounded-xl border text-xs font-medium whitespace-nowrap transition-colors ${
              compact ? 'mx-auto h-10 w-10 justify-center' : 'w-full gap-2.5 px-3 py-2'
            } ${
              activeView === 'chat'
                ? 'border-[var(--border-strong)] bg-[var(--accent-gold-soft)] text-[var(--accent-gold)]'
                : 'border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]'
            }`}
          >
            <MessageSquare className="h-4 w-4 shrink-0" />
            {!compact && <span className="truncate">Normal Chat</span>}
          </button>

          <button
            type="button"
            onClick={() => {
              onNavigate('future-mirror');
              onCloseMobile();
            }}
            title="SV Future Mirror"
            aria-label="SV Future Mirror"
            aria-current={activeView === 'future-mirror' ? 'page' : undefined}
            className={`flex cursor-pointer items-center rounded-xl border text-xs font-semibold tracking-wide whitespace-nowrap transition-colors ${
              compact ? 'mx-auto h-10 w-10 justify-center' : 'w-full gap-2.5 px-3 py-2'
            } ${
              activeView === 'future-mirror'
                ? 'border-[var(--accent-gold)] bg-gradient-to-r from-[#271f0e] to-[#171309] text-[#ebd18c]'
                : 'border-[var(--border-subtle)] bg-[#100e0a] text-[#d5b970] hover:border-[var(--border-strong)] hover:text-[#ebd18c]'
            }`}
          >
            <Compass className="h-4 w-4 shrink-0" />
            {!compact && <span className="truncate">SV Future Mirror</span>}
          </button>
        </div>
      </div>

      {/* Conversations List */}
      <div className={`flex-1 overflow-y-auto pb-3 ${compact ? 'px-2' : 'px-2.5'}`}>
        {compact ? (
          <div className="space-y-1">
            {conversations.slice(0, 12).map((conv) => {
              const isActive = activeView === 'chat' && activeConversationId === conv.id;
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => onSelectConversation(conv.id)}
                  title={conv.title}
                  aria-label={conv.title}
                  className={`mx-auto flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border transition-colors ${
                    isActive
                      ? 'border-[var(--border-strong)] bg-[var(--accent-gold-soft)] text-[var(--accent-gold)]'
                      : 'border-transparent text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <MessageSquare className="h-4 w-4" />
                </button>
              );
            })}
          </div>
        ) : grouped.length === 0 ? (
          <div className="px-3 py-10 text-center">
            <MessageSquare className="mx-auto mb-2.5 h-5 w-5 text-[var(--text-muted)] opacity-55" />
            <p className="text-xs leading-relaxed text-[var(--text-muted)]">
              {searchQuery
                ? 'No matching conversations found.'
                : 'Your recent conversations will appear here.'}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {grouped.map((group) => (
              <div key={group.label}>
                <div className="px-2.5 pb-1.5 text-[11px] font-medium text-[var(--text-muted)]">
                  {group.label}
                </div>
                <div className="space-y-0.5">
                  {group.items.map((conv) => {
                    const isActive = activeView === 'chat' && activeConversationId === conv.id;
                    const isEditing = editingId === conv.id;
                    const isConfirmingDelete = confirmDeleteId === conv.id;

                    return (
                      <div
                        key={conv.id}
                        className={`group relative flex items-center rounded-xl border transition-colors ${
                          isActive
                            ? 'border-[var(--border-strong)] bg-[var(--accent-gold-soft)] text-[var(--text-primary)]'
                            : 'border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {isEditing ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              commitRename();
                            }}
                            className="flex w-full items-center gap-1 px-2 py-1.5"
                          >
                            <input
                              type="text"
                              autoFocus
                              value={editingTitle}
                              onChange={(e) => setEditingTitle(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Escape') setEditingId(null);
                              }}
                              aria-label="Conversation title"
                              className="min-w-0 flex-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 text-xs text-[var(--text-primary)] focus:outline-none"
                            />
                            <button
                              type="submit"
                              className="cursor-pointer rounded-md p-1 text-[var(--accent-gold)] hover:bg-[var(--bg-surface)]"
                              aria-label="Save title"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="cursor-pointer rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface)]"
                              aria-label="Cancel rename"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </form>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                onSelectConversation(conv.id);
                                onCloseMobile();
                              }}
                              className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 px-2.5 py-2 text-left text-[13px]"
                            >
                              <MessageSquare
                                className={`h-3.5 w-3.5 shrink-0 ${
                                  isActive ? 'text-[var(--accent-gold)]' : 'opacity-60'
                                }`}
                              />
                              <span className={`truncate ${isActive ? 'font-medium' : ''}`}>
                                {conv.title}
                              </span>
                            </button>
                            <div
                              className={`flex shrink-0 items-center pr-1.5 ${
                                isConfirmingDelete || isActive
                                  ? 'opacity-100'
                                  : 'opacity-100 sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100 sm:focus-within:opacity-100'
                              }`}
                            >
                              {isConfirmingDelete ? (
                                <div className="flex items-center gap-0.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1 py-0.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onDeleteConversation(conv.id);
                                      setConfirmDeleteId(null);
                                    }}
                                    className="cursor-pointer rounded px-1.5 py-0.5 text-[11px] font-medium text-[var(--danger)] hover:bg-[var(--danger-soft)]"
                                  >
                                    Delete
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="cursor-pointer rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                                    aria-label="Cancel delete"
                                  >
                                    <X className="h-3 w-3" />
                                  </button>
                                </div>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => onTogglePinConversation(conv.id)}
                                    className={`cursor-pointer rounded-md p-1 hover:bg-[var(--bg-surface)] ${
                                      conv.pinned
                                        ? 'text-[var(--accent-gold)]'
                                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                                    }`}
                                    aria-label={conv.pinned ? 'Unpin chat' : 'Pin chat'}
                                    title={conv.pinned ? 'Unpin' : 'Pin'}
                                  >
                                    <Pin className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => beginRename(conv)}
                                    className="cursor-pointer rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
                                    aria-label="Rename chat"
                                    title="Rename"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(conv.id)}
                                    className="cursor-pointer rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                                    aria-label="Delete chat"
                                    title="Delete"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Navigation & User Footer */}
      <nav
        aria-label="Workspace navigation"
        className={`space-y-0.5 border-t border-[var(--border-subtle)] pt-2.5 pb-3 ${
          compact ? 'px-2' : 'px-2.5'
        }`}
      >
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const active = activeView === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                onNavigate(id);
                onCloseMobile();
              }}
              title={label}
              aria-label={label}
              aria-current={active ? 'page' : undefined}
              className={`flex cursor-pointer items-center rounded-xl border text-[13px] transition-colors whitespace-nowrap ${
                compact
                  ? 'mx-auto h-10 w-10 justify-center'
                  : 'w-full gap-2.5 px-3 py-2'
              } ${
                active
                  ? 'border-[var(--border-strong)] bg-[var(--accent-gold-soft)] font-medium text-[var(--accent-gold)]'
                  : 'border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {!compact && <span className="truncate">{label}</span>}
            </button>
          );
        })}

        {compact ? (
          <div className="pt-2 flex flex-col items-center gap-1.5">
            <button
              type="button"
              onClick={() => (user ? onNavigate('settings') : onOpenAuth())}
              title={user ? `${displayName} (${user.email})` : `${displayName} · Sign in`}
              aria-label={user ? 'Open account settings' : 'Sign in'}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--accent-gold-soft)] text-[11px] font-semibold text-[var(--accent-gold)] transition-transform hover:scale-105"
            >
              {initials}
            </button>
            {user && (
              <button
                type="button"
                onClick={onLogout}
                title="Log out"
                aria-label="Log out"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        ) : (
          <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2">
            <button
              type="button"
              onClick={() => {
                if (user) {
                  onNavigate('settings');
                } else {
                  onOpenAuth();
                }
                onCloseMobile();
              }}
              className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left"
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--accent-gold-soft)] text-xs font-semibold text-[var(--accent-gold)]">
                {initials}
              </div>
              <div className="min-w-0">
                <div className="truncate text-xs font-medium text-[var(--text-primary)]">
                  {displayName}
                </div>
                <div className="truncate text-[11px] text-[var(--text-muted)]">
                  {user ? user.email : 'Local history · Sign in'}
                </div>
              </div>
            </button>

            {user ? (
              <button
                type="button"
                onClick={onLogout}
                className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                title="Log out"
                aria-label="Log out"
              >
                <LogOut className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onOpenAuth();
                  onCloseMobile();
                }}
                className="flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--accent-gold-soft)] px-2.5 text-xs font-medium text-[var(--accent-gold)] transition-colors hover:bg-[var(--accent-gold)] hover:text-[var(--accent-gold-text)] whitespace-nowrap"
              >
                <LogIn className="h-3.5 w-3.5" />
                Sign in
              </button>
            )}
          </div>
        )}
      </nav>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden h-full shrink-0 lg:block">{renderContent(isCollapsed)}</aside>

      {/* Mobile slide-over drawer */}
      {isOpenMobile && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <button
            type="button"
            onClick={onCloseMobile}
            className="absolute inset-0 cursor-pointer bg-black/72 backdrop-blur-[2px]"
            aria-label="Close navigation menu"
          />
          <div className="sv-fade-in relative z-10 h-full">{renderContent(false)}</div>
        </div>
      )}
    </>
  );
}

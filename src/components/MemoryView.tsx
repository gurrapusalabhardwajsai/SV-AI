import { useState } from 'react';
import { ArrowLeft, Bookmark, Loader2, Plus, Trash2 } from 'lucide-react';
import type { MemoryCategory, MemoryItem, UserProfile } from '../types.ts';

interface MemoryViewProps {
  user: UserProfile | null;
  memories: MemoryItem[];
  onBack: () => void;
  onAddMemory: (content: string, category: MemoryCategory) => Promise<void>;
  onDeleteMemory: (id: string) => Promise<void>;
  onClearMemories: () => Promise<void>;
}

const CATEGORIES: Array<{ id: MemoryCategory; label: string }> = [
  { id: 'preference', label: 'Preference' },
  { id: 'fact', label: 'Personal fact' },
  { id: 'goal', label: 'Goal' },
  { id: 'study', label: 'Study' },
  { id: 'work', label: 'Work' },
];

export function MemoryView({
  user,
  memories,
  onBack,
  onAddMemory,
  onDeleteMemory,
  onClearMemories,
}: MemoryViewProps) {
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<MemoryCategory>('preference');
  const [saving, setSaving] = useState(false);
  const [filterCat, setFilterCat] = useState<MemoryCategory | 'all'>('all');
  const [confirmClear, setConfirmClear] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = content.trim();
    if (!trimmed) return;
    setSaving(true);
    try {
      await onAddMemory(trimmed, category);
      setContent('');
    } finally {
      setSaving(false);
    }
  };

  const visible =
    filterCat === 'all' ? memories : memories.filter((m) => m.category === filterCat);

  return (
    <div className="sv-fade-in h-full overflow-y-auto px-4 py-6 sm:px-8 sm:py-8">
      <div className="mx-auto max-w-3xl space-y-8 pb-10">
        <div className="border-b border-[var(--border-subtle)] pb-5">
          <button
            type="button"
            onClick={onBack}
            className="mb-2 inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--accent-gold)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to chat
          </button>
          <h1 className="font-[var(--font-display)] text-2xl font-semibold tracking-wide text-[var(--text-primary)] sm:text-3xl">
            Memory
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Explicit facts and preferences saved here are remembered across every SV AI conversation.
            {' '}
            {user
              ? 'Stored privately in your account.'
              : 'Stored locally in this browser until you sign in.'}
          </p>
        </div>

        {/* Add Memory Form */}
        <form
          onSubmit={handleSubmit}
          className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5"
        >
          <label htmlFor="memory-input" className="block text-sm font-semibold text-[var(--accent-gold)]">
            Add a new memory
          </label>
          <textarea
            id="memory-input"
            rows={2}
            maxLength={600}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Example: Explain coding concepts with Python examples first. I am studying Computer Science."
            className="w-full resize-none rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-gold)] focus:outline-none"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1">
              {CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCategory(c.id)}
                  className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs transition-colors whitespace-nowrap ${
                    category === c.id
                      ? 'bg-[var(--accent-gold-soft)] text-[var(--accent-gold)] border border-[var(--border-strong)] font-medium'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
            <button
              type="submit"
              disabled={saving || content.trim().length < 2}
              className="sv-gold-btn inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
              Save memory
            </button>
          </div>
        </form>

        {/* Filter + List */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setFilterCat('all')}
                className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  filterCat === 'all'
                    ? 'sv-gold-btn font-semibold'
                    : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
                }`}
              >
                All ({memories.length})
              </button>
              {CATEGORIES.map((c) => {
                const count = memories.filter((m) => m.category === c.id).length;
                if (count === 0) return null;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setFilterCat(c.id)}
                    className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                      filterCat === c.id
                        ? 'sv-gold-btn font-semibold'
                        : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {c.label} ({count})
                  </button>
                );
              })}
            </div>

            {memories.length > 0 && (
              confirmClear ? (
                <div className="flex items-center gap-1.5 rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-2 py-1">
                  <button
                    type="button"
                    onClick={async () => {
                      await onClearMemories();
                      setConfirmClear(false);
                    }}
                    className="cursor-pointer rounded-lg bg-[var(--danger)] px-2.5 py-1 text-xs font-semibold text-white"
                  >
                    Confirm clear
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="cursor-pointer px-2 text-xs text-[var(--text-secondary)]"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--danger)]/35 px-3 py-1.5 text-xs font-medium text-[var(--danger)] hover:bg-[var(--danger-soft)]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear all
                </button>
              )
            )}
          </div>

          {visible.length === 0 ? (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10 text-center">
              <Bookmark className="mx-auto mb-2.5 h-6 w-6 text-[var(--text-muted)] opacity-60" />
              <p className="text-sm text-[var(--text-secondary)]">No saved memories yet.</p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Add preferences, goals, or study context above—or save any message directly from chat.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)] overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              {visible.map((item) => (
                <div
                  key={item.id}
                  className="flex items-start justify-between gap-4 p-4"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm leading-relaxed text-[var(--text-primary)]">{item.content}</p>
                    <div className="mt-1.5 text-xs text-[var(--text-muted)]">
                      <span className="capitalize">{item.category}</span>
                      <span aria-hidden="true"> · </span>
                      <span className="tabular-nums">
                        {new Date(item.updatedAt).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteMemory(item.id)}
                    className="shrink-0 cursor-pointer rounded-lg p-2 text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                    aria-label="Delete memory"
                    title="Delete memory"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

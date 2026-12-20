import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  ArrowUpRight,
  BookmarkCheck,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  FutureMirrorConversation,
  FutureProgressEntry,
  FutureTrackerStatus,
} from '../../types.ts';

interface FutureTrackerPanelProps {
  conversations: FutureMirrorConversation[];
  activeConversationId: string | null;
  onOpenDecision: (id: string) => void;
  onUpdateConversation: (conv: FutureMirrorConversation) => void;
  onDeleteConversation: (id: string) => void;
  onRequestRecommendation: (conv: FutureMirrorConversation) => Promise<void>;
  loadingRecId: string | null;
}

const STATUS_OPTIONS: Array<{ value: FutureTrackerStatus; label: string }> = [
  { value: 'exploring', label: 'Exploring' },
  { value: 'in-progress', label: 'In Progress' },
  { value: 'pivoted', label: 'Pivoted' },
  { value: 'completed', label: 'Completed' },
];

export function FutureTrackerPanel({
  conversations,
  activeConversationId,
  onOpenDecision,
  onUpdateConversation,
  onDeleteConversation,
  onRequestRecommendation,
  loadingRecId,
}: FutureTrackerPanelProps) {
  const saved = conversations.filter(
    (c) => c.savedToTracker || (c.scenarios && c.scenarios.length > 0) || c.actionPlan
  );

  const [selectedId, setSelectedId] = useState<string | null>(
    saved.find((c) => c.id === activeConversationId)?.id || saved[0]?.id || null
  );
  const [note, setNote] = useState('');
  const [decisionChange, setDecisionChange] = useState('');
  const [progressInput, setProgressInput] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const current = saved.find((c) => c.id === selectedId) || saved[0] || null;

  if (!saved.length || !current) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-16 text-center">
        <BookmarkCheck className="mb-3 h-8 w-8 text-[var(--accent-gold)] opacity-80" />
        <h3 className="font-[var(--font-display)] text-xl font-semibold text-[var(--text-primary)]">
          My Future Tracker
        </h3>
        <p className="mt-2 max-w-md text-sm text-[var(--text-secondary)]">
          Save any future scenario or action plan to track real progress, record life changes,
          compare actual progress against your original plan, and get updated AI guidance.
        </p>
      </div>
    );
  }

  const planTotal = current.actionPlan?.tasks.length || 0;
  const planDone = current.actionPlan?.tasks.filter((t) => t.completed).length || 0;
  const planPct = planTotal > 0 ? Math.round((planDone / planTotal) * 100) : 0;
  const actualPct = progressInput !== null ? progressInput : current.progressPercent ?? planPct;

  const logProgress = (e: React.FormEvent) => {
    e.preventDefault();
    if (!note.trim()) return;
    const entry: FutureProgressEntry = {
      id: `prog-${Date.now()}`,
      date: new Date().toISOString(),
      note: note.trim(),
      actualProgressPercent: Math.min(Math.max(actualPct, 0), 100),
      decisionChange: decisionChange.trim() || undefined,
    };
    const next: FutureMirrorConversation = {
      ...current,
      savedToTracker: true,
      progressPercent: entry.actualProgressPercent,
      trackerStatus:
        entry.actualProgressPercent >= 100
          ? 'completed'
          : current.trackerStatus || 'in-progress',
      progressEntries: [entry, ...(current.progressEntries || [])],
      updatedAt: new Date().toISOString(),
    };
    onUpdateConversation(next);
    setNote('');
    setDecisionChange('');
    setProgressInput(null);
  };

  return (
    <div className="grid gap-5 pb-8 lg:grid-cols-[280px_minmax(0,1fr)]">
      {/* Saved decisions list */}
      <div className="space-y-2">
        <div className="px-1 text-xs font-semibold tracking-wide text-[var(--accent-gold)] uppercase">
          Saved Decisions ({saved.length})
        </div>
        <div className="space-y-2">
          {saved.map((item) => {
            const active = item.id === current.id;
            const totalTasks = item.actionPlan?.tasks.length || 0;
            const doneTasks = item.actionPlan?.tasks.filter((t) => t.completed).length || 0;
            const displayPct =
              item.progressPercent ??
              (totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0);

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSelectedId(item.id);
                  setProgressInput(null);
                  setConfirmDeleteId(null);
                }}
                className={`w-full cursor-pointer rounded-xl border p-3 text-left transition-colors ${
                  active
                    ? 'border-[var(--border-strong)] bg-[var(--accent-gold-soft)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]/60'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
                    {item.title}
                  </span>
                  <span className="shrink-0 text-[11px] tabular-nums text-[var(--accent-gold)]">
                    {displayPct}%
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                  <span className="capitalize">{(item.trackerStatus || 'exploring').replace('-', ' ')}</span>
                  <span>{new Date(item.updatedAt).toLocaleDateString()}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Decision Detail */}
      <div className="space-y-5">
        <section className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-semibold tracking-wide text-[var(--accent-gold)] uppercase">
                Tracked Decision
              </div>
              <h3 className="mt-1 font-[var(--font-display)] text-xl font-semibold text-[var(--text-primary)]">
                {current.title}
              </h3>
              {current.decisionTopic && (
                <p className="mt-1 text-xs text-[var(--text-secondary)]">{current.decisionTopic}</p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={current.trackerStatus || 'exploring'}
                onChange={(e) =>
                  onUpdateConversation({
                    ...current,
                    savedToTracker: true,
                    trackerStatus: e.target.value as FutureTrackerStatus,
                    updatedAt: new Date().toISOString(),
                  })
                }
                aria-label="Decision status"
                className="rounded-lg border border-[var(--border-subtle)] bg-black/40 px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--border-strong)] focus:outline-none"
              >
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => onOpenDecision(current.id)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--accent-gold-soft)] px-2.5 py-1.5 text-xs font-medium text-[var(--accent-gold)] hover:bg-[var(--accent-gold)] hover:text-black"
              >
                Reopen
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>

              {confirmDeleteId === current.id ? (
                <div className="flex items-center gap-1 rounded-lg border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-2 py-1 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteConversation(current.id);
                      setConfirmDeleteId(null);
                      setSelectedId(null);
                    }}
                    className="cursor-pointer font-semibold text-[var(--danger)]"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className="cursor-pointer text-[var(--text-muted)]"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(current.id)}
                  aria-label="Delete saved decision"
                  className="cursor-pointer rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {/* Actual vs Plan comparison bars */}
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-black/25 p-3.5">
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="text-[var(--text-secondary)]">Original Action Plan</span>
                <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                  {planPct}% ({planDone}/{planTotal})
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-[#9a958b] transition-all"
                  style={{ width: `${planPct}%` }}
                />
              </div>
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-black/25 p-3.5">
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="text-[var(--text-secondary)]">Actual Reported Progress</span>
                <span className="font-semibold tabular-nums text-[var(--accent-gold)]">
                  {actualPct}%
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#a88232] to-[#dfc27e] transition-all"
                  style={{ width: `${actualPct}%` }}
                />
              </div>
            </div>
          </div>
        </section>

        {/* Log Progress Update */}
        <form
          onSubmit={logProgress}
          className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-semibold text-[var(--text-primary)]">
              Record Progress or Decision Change
            </h4>
            <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
              <span>Progress:</span>
              <input
                type="range"
                min={0}
                max={100}
                value={actualPct}
                onChange={(e) => setProgressInput(Number(e.target.value))}
                className="accent-[#c9a24b]"
              />
              <span className="w-9 text-right font-semibold tabular-nums text-[var(--accent-gold)]">
                {actualPct}%
              </span>
            </label>
          </div>

          <textarea
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="What happened since your last check-in? What did you learn?"
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-black/35 px-3.5 py-2.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)] focus:outline-none"
          />

          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="text"
              value={decisionChange}
              onChange={(e) => setDecisionChange(e.target.value)}
              placeholder="Important change or pivot (optional)"
              className="min-w-[200px] flex-1 rounded-xl border border-[var(--border-subtle)] bg-black/35 px-3.5 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!note.trim()}
              className="sv-gold-btn inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-45"
            >
              <Plus className="h-3.5 w-3.5" />
              Save Update
            </button>
          </div>
        </form>

        {/* Updated AI Recommendation */}
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[var(--accent-gold)]" />
              <h4 className="text-sm font-semibold text-[var(--text-primary)]">
                Updated AI Recommendations
              </h4>
            </div>
            <button
              type="button"
              disabled={loadingRecId === current.id}
              onClick={() => onRequestRecommendation(current)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--accent-gold-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-gold)] transition-colors hover:bg-[var(--accent-gold)] hover:text-black disabled:opacity-50"
            >
              {loadingRecId === current.id ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              {current.recommendation ? 'Refresh Recommendations' : 'Generate Recommendations'}
            </button>
          </div>

          {current.recommendation ? (
            <div className="mt-3 rounded-xl border border-[var(--border-subtle)] bg-black/25 p-4 text-xs leading-relaxed text-[var(--text-secondary)]">
              <div className="sv-markdown">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{current.recommendation}</ReactMarkdown>
              </div>
              {current.recommendationUpdatedAt && (
                <div className="mt-3 text-[11px] text-[var(--text-muted)]">
                  Updated {new Date(current.recommendationUpdatedAt).toLocaleString()}
                </div>
              )}
            </div>
          ) : (
            <p className="mt-2 text-xs text-[var(--text-muted)]">
              Log your progress above, then ask Gemini to compare your real progress against your
              original plan and suggest next steps.
            </p>
          )}
        </section>

        {/* Progress History Log */}
        {current.progressEntries && current.progressEntries.length > 0 && (
          <section className="space-y-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <h4 className="text-sm font-semibold text-[var(--text-primary)]">Progress Journal</h4>
            <ul className="space-y-2.5">
              {current.progressEntries.map((entry) => (
                <li
                  key={entry.id}
                  className="rounded-xl border border-[var(--border-subtle)] bg-black/25 p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                    <span>{new Date(entry.date).toLocaleString()}</span>
                    <span className="font-semibold tabular-nums text-[var(--accent-gold)]">
                      {entry.actualProgressPercent}%
                    </span>
                  </div>
                  <p className="mt-1 leading-relaxed text-[var(--text-primary)]">{entry.note}</p>
                  {entry.decisionChange && (
                    <p className="mt-1 text-[11px] text-[var(--accent-gold)]">
                      Change recorded: {entry.decisionChange}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}

import { useState } from 'react';
import {
  Calendar,
  Check,
  CheckCircle2,
  Circle,
  ListChecks,
  Pencil,
  Plus,
  Save,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  FutureActionHorizon,
  FutureActionPlan,
  FutureActionTask,
  FutureScenario,
} from '../../types.ts';

interface FutureActionPlanPanelProps {
  decisionTopic?: string;
  scenarios: FutureScenario[];
  actionPlan?: FutureActionPlan;
  isGeneratingPlan: boolean;
  onBuildActionPlan: (scenario: FutureScenario) => void;
  onUpdateActionPlan: (plan: FutureActionPlan) => void;
  onSaveToTracker: () => void;
}

const HORIZONS: Array<{ id: FutureActionHorizon; label: string; subtitle: string }> = [
  { id: 'daily', label: 'Daily Tasks', subtitle: 'Consistent everyday actions' },
  { id: 'weekly', label: 'Weekly Goals', subtitle: 'Short-term weekly checkpoints' },
  { id: 'monthly', label: 'Monthly Milestones', subtitle: 'Measurable monthly progress' },
  { id: 'long-term', label: 'Long-Term Goals', subtitle: 'Strategic destination markers' },
];

export function FutureActionPlanPanel({
  decisionTopic,
  scenarios,
  actionPlan,
  isGeneratingPlan,
  onBuildActionPlan,
  onUpdateActionPlan,
  onSaveToTracker,
}: FutureActionPlanPanelProps) {
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDue, setEditDue] = useState('');
  const [newTaskHorizon, setNewTaskHorizon] = useState<FutureActionHorizon>('daily');
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDue, setNewTaskDue] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  const toggleTask = (taskId: string) => {
    if (!actionPlan) return;
    const nextTasks = actionPlan.tasks.map((t) =>
      t.id === taskId ? { ...t, completed: !t.completed } : t
    );
    onUpdateActionPlan({ ...actionPlan, tasks: nextTasks, updatedAt: new Date().toISOString() });
  };

  const deleteTask = (taskId: string) => {
    if (!actionPlan) return;
    const nextTasks = actionPlan.tasks.filter((t) => t.id !== taskId);
    onUpdateActionPlan({ ...actionPlan, tasks: nextTasks, updatedAt: new Date().toISOString() });
  };

  const startEdit = (task: FutureActionTask) => {
    setEditingTaskId(task.id);
    setEditTitle(task.title);
    setEditDue(task.dueLabel || '');
  };

  const commitEdit = () => {
    if (!actionPlan || !editingTaskId || !editTitle.trim()) {
      setEditingTaskId(null);
      return;
    }
    const nextTasks = actionPlan.tasks.map((t) =>
      t.id === editingTaskId
        ? { ...t, title: editTitle.trim(), dueLabel: editDue.trim() || undefined }
        : t
    );
    onUpdateActionPlan({ ...actionPlan, tasks: nextTasks, updatedAt: new Date().toISOString() });
    setEditingTaskId(null);
  };

  const addCustomTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionPlan || !newTaskTitle.trim()) return;
    const task: FutureActionTask = {
      id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      horizon: newTaskHorizon,
      title: newTaskTitle.trim(),
      dueLabel: newTaskDue.trim() || undefined,
      completed: false,
      isCustom: true,
    };
    onUpdateActionPlan({
      ...actionPlan,
      tasks: [...actionPlan.tasks, task],
      updatedAt: new Date().toISOString(),
    });
    setNewTaskTitle('');
    setNewTaskDue('');
  };

  const handleSaveClick = () => {
    onSaveToTracker();
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2200);
  };

  if (!actionPlan) {
    return (
      <div className="space-y-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-center sm:p-10">
        <ListChecks className="mx-auto h-9 w-9 text-[var(--accent-gold)] opacity-85" />
        <div>
          <h3 className="font-[var(--font-display)] text-xl font-semibold text-[var(--text-primary)]">
            Build My Action Plan
          </h3>
          <p className="mx-auto mt-2 max-w-lg text-sm text-[var(--text-secondary)]">
            {scenarios.length
              ? 'Select a scenario below and SV Future Mirror will generate daily tasks, weekly goals, monthly milestones, deadlines, and progress tracking.'
              : 'First explore three future scenarios in Chat, then return here to generate a tailored step-by-step action plan.'}
          </p>
        </div>

        {scenarios.length > 0 && (
          <div className="mx-auto grid max-w-3xl gap-3 text-left sm:grid-cols-3">
            {scenarios.map((s) => (
              <button
                key={s.kind}
                type="button"
                disabled={isGeneratingPlan}
                onClick={() => onBuildActionPlan(s)}
                className="sv-card-hover flex cursor-pointer flex-col rounded-xl border border-[var(--border-strong)] bg-black/30 p-4 text-left disabled:opacity-50"
              >
                <span className="text-[11px] font-semibold tracking-wide text-[var(--accent-gold)] uppercase">
                  {s.kind === 'best' ? 'Best Possible' : s.kind === 'risk' ? 'Risk Path' : 'Most Likely'}
                </span>
                <span className="mt-1 text-sm font-semibold text-[var(--text-primary)]">
                  {s.title}
                </span>
                <span className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent-gold)]">
                  <Sparkles className="h-3.5 w-3.5" />
                  {isGeneratingPlan ? 'Generating...' : 'Build Plan'}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  const total = actionPlan.tasks.length;
  const completed = actionPlan.tasks.filter((t) => t.completed).length;
  const pct = total > 0 ? Math.round((completed / total) * 100) : 0;

  return (
    <div className="space-y-6 pb-8">
      {/* Header & progress summary */}
      <section className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-semibold tracking-wide text-[var(--accent-gold)] uppercase">
              Action Plan · {actionPlan.scenarioKind.toUpperCase()} Scenario
            </div>
            <h2 className="mt-1 font-[var(--font-display)] text-2xl font-semibold text-[var(--text-primary)]">
              {actionPlan.scenarioTitle}
            </h2>
            {decisionTopic && (
              <p className="mt-1 text-xs text-[var(--text-muted)]">Goal: {decisionTopic}</p>
            )}
            <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
              {actionPlan.summary}
            </p>
            <div className="mt-2.5 inline-flex items-center gap-1.5 text-xs text-[var(--accent-gold)]">
              <Calendar className="h-3.5 w-3.5 shrink-0" />
              <span>{actionPlan.deadlinesSummary}</span>
            </div>
          </div>

          <div className="flex shrink-0 flex-col items-end gap-2">
            <button
              type="button"
              onClick={handleSaveClick}
              className="sv-gold-btn inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
            >
              {savedNotice ? <Check className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}
              {savedNotice ? 'Saved to Tracker' : 'Save Plan'}
            </button>
            {scenarios.length > 0 && (
              <button
                type="button"
                disabled={isGeneratingPlan}
                onClick={() => {
                  const chosen =
                    scenarios.find((s) => s.kind === actionPlan.scenarioKind) || scenarios[0];
                  onBuildActionPlan(chosen);
                }}
                className="cursor-pointer text-[11px] text-[var(--text-muted)] transition-colors hover:text-[var(--accent-gold)] disabled:opacity-50"
              >
                {isGeneratingPlan ? 'Regenerating...' : 'Regenerate with AI'}
              </button>
            )}
          </div>
        </div>

        <div className="mt-5">
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="font-medium text-[var(--text-secondary)]">
              Plan Completion ({completed} of {total} tasks)
            </span>
            <span className="font-semibold tabular-nums text-[var(--accent-gold)]">{pct}%</span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#a88232] to-[#dfc27e] transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      </section>

      {/* Add Personal Task */}
      <form
        onSubmit={addCustomTask}
        className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
      >
        <select
          value={newTaskHorizon}
          onChange={(e) => setNewTaskHorizon(e.target.value as FutureActionHorizon)}
          aria-label="Task horizon"
          className="rounded-xl border border-[var(--border-subtle)] bg-black/40 px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--border-strong)] focus:outline-none"
        >
          {HORIZONS.map((h) => (
            <option key={h.id} value={h.id}>
              {h.label}
            </option>
          ))}
        </select>
        <input
          type="text"
          value={newTaskTitle}
          onChange={(e) => setNewTaskTitle(e.target.value)}
          placeholder="Add a personal task..."
          className="min-w-[180px] flex-1 rounded-xl border border-[var(--border-subtle)] bg-black/40 px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)] focus:outline-none"
        />
        <input
          type="text"
          value={newTaskDue}
          onChange={(e) => setNewTaskDue(e.target.value)}
          placeholder="Deadline (optional)"
          className="w-36 rounded-xl border border-[var(--border-subtle)] bg-black/40 px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)] focus:outline-none"
        />
        <button
          type="submit"
          disabled={!newTaskTitle.trim()}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--accent-gold-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-gold)] transition-colors hover:bg-[var(--accent-gold)] hover:text-[var(--accent-gold-text)] disabled:opacity-40"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Task
        </button>
      </form>

      {/* Horizon Buckets */}
      <div className="grid gap-4 lg:grid-cols-2">
        {HORIZONS.map((horizon) => {
          const items = actionPlan.tasks.filter((t) => t.horizon === horizon.id);
          return (
            <section
              key={horizon.id}
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5"
            >
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-[var(--accent-gold)]">
                    {horizon.label}
                  </h3>
                  <p className="text-[11px] text-[var(--text-muted)]">{horizon.subtitle}</p>
                </div>
                <span className="text-xs tabular-nums text-[var(--text-muted)]">
                  {items.filter((i) => i.completed).length}/{items.length}
                </span>
              </div>

              {items.length === 0 ? (
                <p className="py-4 text-xs text-[var(--text-muted)]">
                  No tasks in this horizon yet. Add one above.
                </p>
              ) : (
                <ul className="space-y-2">
                  {items.map((task) => {
                    const isEditing = editingTaskId === task.id;
                    return (
                      <li
                        key={task.id}
                        className="rounded-xl border border-[var(--border-subtle)] bg-black/25 p-3"
                      >
                        {isEditing ? (
                          <div className="space-y-2">
                            <input
                              type="text"
                              autoFocus
                              value={editTitle}
                              onChange={(e) => setEditTitle(e.target.value)}
                              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none"
                            />
                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                value={editDue}
                                onChange={(e) => setEditDue(e.target.value)}
                                placeholder="Deadline"
                                className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs text-[var(--text-primary)] focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={commitEdit}
                                className="cursor-pointer rounded-lg bg-[var(--accent-gold)] px-2.5 py-1 text-xs font-semibold text-black"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingTaskId(null)}
                                className="cursor-pointer rounded-lg p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                                aria-label="Cancel edit"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-start gap-2.5">
                            <button
                              type="button"
                              onClick={() => toggleTask(task.id)}
                              className="mt-0.5 shrink-0 cursor-pointer text-[var(--accent-gold)]"
                              aria-label={task.completed ? 'Mark incomplete' : 'Mark complete'}
                            >
                              {task.completed ? (
                                <CheckCircle2 className="h-4.5 w-4.5" />
                              ) : (
                                <Circle className="h-4.5 w-4.5 text-[var(--text-muted)] hover:text-[var(--accent-gold)]" />
                              )}
                            </button>
                            <div className="min-w-0 flex-1">
                              <div
                                className={`text-xs font-medium ${
                                  task.completed
                                    ? 'text-[var(--text-muted)] line-through'
                                    : 'text-[var(--text-primary)]'
                                }`}
                              >
                                {task.title}
                              </div>
                              {task.description && (
                                <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--text-muted)]">
                                  {task.description}
                                </p>
                              )}
                              {task.dueLabel && (
                                <div className="mt-1 inline-flex items-center gap-1 text-[11px] text-[var(--accent-gold)]/85">
                                  <Calendar className="h-3 w-3" />
                                  {task.dueLabel}
                                </div>
                              )}
                            </div>
                            <div className="flex shrink-0 items-center gap-0.5">
                              <button
                                type="button"
                                onClick={() => startEdit(task)}
                                className="cursor-pointer rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
                                aria-label="Edit task"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteTask(task.id)}
                                className="cursor-pointer rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                                aria-label="Delete task"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}

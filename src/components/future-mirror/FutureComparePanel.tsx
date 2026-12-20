import { AlertTriangle, GitCompareArrows, ListChecks } from 'lucide-react';
import type { FutureScenario, FutureScenarioKind } from '../../types.ts';

interface FutureComparePanelProps {
  decisionTopic?: string;
  scenarios: FutureScenario[];
  isGeneratingPlan?: boolean;
  onBuildActionPlan: (scenario: FutureScenario) => void;
  onGenerateScenarios: () => void;
}

const LABELS: Record<FutureScenarioKind, string> = {
  best: 'Best Possible Future',
  likely: 'Most Likely Future',
  risk: 'Risk Future',
};

const SCORE_COLORS: Record<FutureScenarioKind, string> = {
  best: '#dfc27e',
  likely: '#a6a29a',
  risk: '#d07575',
};

export function FutureComparePanel({
  decisionTopic,
  scenarios,
  isGeneratingPlan,
  onBuildActionPlan,
  onGenerateScenarios,
}: FutureComparePanelProps) {
  if (!scenarios.length) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-16 text-center">
        <GitCompareArrows className="mb-3 h-8 w-8 text-[var(--accent-gold)] opacity-80" />
        <h3 className="font-[var(--font-display)] text-xl font-semibold text-[var(--text-primary)]">
          Compare My Futures
        </h3>
        <p className="mt-2 max-w-md text-sm text-[var(--text-secondary)]">
          Explore three possible futures in this conversation first, then compare benefits, risks,
          effort, time horizon, and outcomes side by side.
        </p>
        <button
          type="button"
          onClick={onGenerateScenarios}
          className="sv-gold-btn mt-5 inline-flex cursor-pointer items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold"
        >
          Explore 3 Futures Now
        </button>
      </div>
    );
  }

  const rows: Array<{
    label: string;
    render: (s: FutureScenario) => string;
  }> = [
    { label: 'Possible Outcome', render: (s) => s.outcome },
    { label: 'Time Required', render: (s) => s.timeHorizon },
    { label: 'Effort Required', render: (s) => s.requiredEffort },
    { label: 'Key Benefits', render: (s) => s.benefits.join(' · ') },
    { label: 'Opportunities', render: (s) => s.opportunities.join(' · ') },
    { label: 'Risks & Obstacles', render: (s) => [...s.warningSigns, ...s.obstacles].slice(0, 4).join(' · ') },
    { label: 'Challenges', render: (s) => s.challenges.join(' · ') },
    { label: 'Prevention / Backup', render: (s) => s.preventionStrategies.join(' · ') },
  ];

  const metrics: Array<{ key: 'benefitScore' | 'riskScore' | 'effortScore'; label: string }> = [
    { key: 'benefitScore', label: 'Potential Benefit (1–10)' },
    { key: 'riskScore', label: 'Relative Risk (1–10)' },
    { key: 'effortScore', label: 'Required Effort (1–10)' },
  ];

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium tracking-wide text-[var(--accent-gold)] uppercase">
            Side-by-Side Comparison
          </p>
          <h2 className="mt-1 font-[var(--font-display)] text-2xl font-semibold text-[var(--text-primary)]">
            Compare My Futures
          </h2>
          {decisionTopic && (
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Decision: <span className="text-[var(--text-primary)]">{decisionTopic}</span>
            </p>
          )}
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-muted)]">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" />
          Relative estimates only — not guarantees.
        </div>
      </div>

      {/* Interactive Comparative Bar Chart */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            Scenario Trade-Off Chart
          </h3>
          <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--text-secondary)]">
            {scenarios.map((s) => (
              <span key={s.kind} className="inline-flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: SCORE_COLORS[s.kind] }}
                />
                {LABELS[s.kind]}
              </span>
            ))}
          </div>
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          {metrics.map((metric) => (
            <div key={metric.key} className="rounded-xl border border-[var(--border-subtle)] bg-black/25 p-4">
              <div className="mb-3 text-xs font-medium text-[var(--text-secondary)]">
                {metric.label}
              </div>
              <div className="space-y-3">
                {scenarios.map((s) => {
                  const val = Math.min(Math.max(s[metric.key], 1), 10);
                  return (
                    <div key={s.kind}>
                      <div className="mb-1 flex items-center justify-between text-[11px]">
                        <span className="text-[var(--text-muted)]">{LABELS[s.kind].replace(' Future', '')}</span>
                        <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                          {val}/10
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${val * 10}%`,
                            backgroundColor: SCORE_COLORS[s.kind],
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Scenario Summary Cards + Action Plan Buttons */}
      <div className="grid gap-4 md:grid-cols-3">
        {scenarios.map((s) => (
          <div
            key={s.kind}
            className="flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
          >
            <div>
              <div className="text-[11px] font-semibold tracking-wide text-[var(--accent-gold)] uppercase">
                {LABELS[s.kind]}
              </div>
              <h4 className="mt-1 font-[var(--font-display)] text-base font-semibold text-[var(--text-primary)]">
                {s.title}
              </h4>
              <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                {s.summary}
              </p>
            </div>
            <button
              type="button"
              disabled={isGeneratingPlan}
              onClick={() => onBuildActionPlan(s)}
              className="sv-gold-btn mt-4 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold disabled:opacity-50"
            >
              <ListChecks className="h-3.5 w-3.5" />
              {isGeneratingPlan ? 'Building...' : 'Build Action Plan'}
            </button>
          </div>
        ))}
      </div>

      {/* Detailed Comparison Matrix */}
      <section className="overflow-x-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <table className="w-full min-w-[680px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[var(--border-subtle)] bg-black/35">
              <th className="w-40 px-4 py-3 font-semibold text-[var(--accent-gold)]">Dimension</th>
              {scenarios.map((s) => (
                <th key={s.kind} className="px-4 py-3 font-semibold text-[var(--text-primary)]">
                  {LABELS[s.kind]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, idx) => (
              <tr
                key={row.label}
                className={idx % 2 === 0 ? 'border-b border-[var(--border-subtle)]/60' : 'border-b border-[var(--border-subtle)]/60 bg-black/15'}
              >
                <td className="px-4 py-3 align-top font-medium text-[var(--accent-gold)]">
                  {row.label}
                </td>
                {scenarios.map((s) => (
                  <td
                    key={s.kind}
                    className="px-4 py-3 align-top leading-relaxed text-[var(--text-secondary)]"
                  >
                    {row.render(s)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}

import { useState } from 'react';
import {
  AlertTriangle,
  BookmarkCheck,
  BookmarkPlus,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  GitCompareArrows,
  ListChecks,
  ShieldAlert,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import type { FutureScenario, FutureScenarioKind } from '../../types.ts';

interface FutureScenarioCardsProps {
  scenarios: FutureScenario[];
  selectedKind?: FutureScenarioKind;
  savedToTracker?: boolean;
  isGeneratingPlan?: boolean;
  onBuildActionPlan: (scenario: FutureScenario) => void;
  onCompare: () => void;
  onSaveDecision?: () => void;
}

const META: Record<
  FutureScenarioKind,
  {
    badge: string;
    border: string;
    accent: string;
    bg: string;
    icon: typeof Sparkles;
  }
> = {
  best: {
    badge: 'Best Possible Future',
    border: 'border-[#c9a24b]/60',
    accent: 'text-[#dfc27e]',
    bg: 'bg-[#17130a]',
    icon: Sparkles,
  },
  likely: {
    badge: 'Most Likely Future',
    border: 'border-[var(--border-strong)]',
    accent: 'text-[var(--text-primary)]',
    bg: 'bg-[var(--bg-surface)]',
    icon: TrendingUp,
  },
  risk: {
    badge: 'Risk Future',
    border: 'border-[#8f4c4c]/55',
    accent: 'text-[#e39b9b]',
    bg: 'bg-[#171011]',
    icon: ShieldAlert,
  },
};

function DetailList({ label, items }: { label: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div>
      <h5 className="text-[11px] font-semibold tracking-wide text-[var(--accent-gold)] uppercase">
        {label}
      </h5>
      <ul className="mt-1.5 space-y-1 text-xs leading-relaxed text-[var(--text-secondary)]">
        {items.map((item, idx) => (
          <li key={idx} className="flex items-start gap-2">
            <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[var(--accent-gold)]/70" />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function FutureScenarioCards({
  scenarios,
  selectedKind,
  savedToTracker,
  isGeneratingPlan,
  onBuildActionPlan,
  onCompare,
  onSaveDecision,
}: FutureScenarioCardsProps) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  if (!scenarios.length) return null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" />
          <span>AI-generated possibilities for planning — not guaranteed predictions.</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onSaveDecision && (
            <button
              type="button"
              onClick={onSaveDecision}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--accent-gold)]"
            >
              {savedToTracker ? (
                <>
                  <BookmarkCheck className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
                  Saved to Tracker
                </>
              ) : (
                <>
                  <BookmarkPlus className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
                  Save Decision
                </>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={onCompare}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--accent-gold-soft)] px-3 py-1.5 text-xs font-medium text-[var(--accent-gold)] transition-colors hover:bg-[var(--accent-gold)] hover:text-[var(--accent-gold-text)]"
          >
            <GitCompareArrows className="h-3.5 w-3.5" />
            Compare My Futures
          </button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {scenarios.map((scenario) => {
          const meta = META[scenario.kind] || META.likely;
          const Icon = meta.icon;
          const isOpen = Boolean(expanded[scenario.kind]);
          const isSelected = selectedKind === scenario.kind;

          return (
            <article
              key={scenario.kind}
              className={`sv-card-hover flex flex-col rounded-2xl border p-4 sm:p-5 ${meta.border} ${meta.bg} ${
                isSelected ? 'ring-1 ring-[var(--accent-gold)]' : ''
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-black/40">
                    <Icon className={`h-4 w-4 ${meta.accent}`} />
                  </div>
                  <div>
                    <div className={`text-[11px] font-semibold tracking-wide uppercase ${meta.accent}`}>
                      {meta.badge}
                    </div>
                    <h4 className="font-[var(--font-display)] text-base leading-snug font-semibold text-[var(--text-primary)]">
                      {scenario.title}
                    </h4>
                  </div>
                </div>
              </div>

              <p className="mt-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                {scenario.summary}
              </p>

              <div className="mt-3 rounded-xl border border-[var(--border-subtle)] bg-black/30 p-3">
                <div className="text-[11px] font-medium text-[var(--text-muted)]">Possible outcome</div>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-primary)]">
                  {scenario.outcome}
                </p>
              </div>

              {/* Compact meta strip */}
              <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
                <div className="flex items-center gap-1.5 rounded-lg bg-black/25 px-2.5 py-1.5 text-[var(--text-secondary)]">
                  <Clock className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" />
                  <span className="truncate">{scenario.timeHorizon}</span>
                </div>
                <div className="flex items-center gap-1.5 rounded-lg bg-black/25 px-2.5 py-1.5 text-[var(--text-secondary)]">
                  <Compass className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" />
                  <span className="truncate">Effort {scenario.effortScore}/10</span>
                </div>
              </div>

              {/* Key score bars */}
              <div className="mt-3 space-y-1.5 text-[11px]">
                {[
                  { label: 'Benefit', value: scenario.benefitScore, color: 'bg-[#dfc27e]' },
                  { label: 'Risk', value: scenario.riskScore, color: 'bg-[#d07575]' },
                  { label: 'Effort', value: scenario.effortScore, color: 'bg-[#949088]' },
                ].map((bar) => (
                  <div key={bar.label} className="flex items-center gap-2">
                    <span className="w-12 text-[var(--text-muted)]">{bar.label}</span>
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                      <div
                        className={`h-full rounded-full ${bar.color} transition-all duration-300`}
                        style={{ width: `${Math.min(Math.max(bar.value, 1), 10) * 10}%` }}
                      />
                    </div>
                    <span className="w-7 text-right tabular-nums text-[var(--text-secondary)]">
                      {bar.value}/10
                    </span>
                  </div>
                ))}
              </div>

              {/* Expandable full details */}
              <button
                type="button"
                onClick={() =>
                  setExpanded((prev) => ({ ...prev, [scenario.kind]: !prev[scenario.kind] }))
                }
                className="mt-3 flex w-full cursor-pointer items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-black/20 px-3 py-2 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
              >
                <span>{isOpen ? 'Hide full breakdown' : 'View full breakdown'}</span>
                {isOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              </button>

              {isOpen && (
                <div className="mt-3 space-y-3 border-t border-[var(--border-subtle)] pt-3">
                  <DetailList label="Opportunities" items={scenario.opportunities} />
                  <DetailList label="Benefits" items={scenario.benefits} />
                  <DetailList label="Actions Required" items={scenario.actionsRequired} />
                  <DetailList label="Helpful Factors" items={scenario.helpfulFactors} />
                  <DetailList label="Challenges & Obstacles" items={[...scenario.challenges, ...scenario.obstacles]} />
                  <DetailList label="Warning Signs" items={scenario.warningSigns} />
                  <DetailList label="Prevention Strategies" items={scenario.preventionStrategies} />
                  <DetailList label="Advantages" items={scenario.advantages} />
                  <DetailList label="Disadvantages" items={scenario.disadvantages} />
                  <div>
                    <h5 className="text-[11px] font-semibold tracking-wide text-[var(--accent-gold)] uppercase">
                      Required Effort
                    </h5>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {scenario.requiredEffort}
                    </p>
                  </div>
                  <DetailList label="Important Assumptions" items={scenario.assumptions} />
                  <DetailList label="Uncertainties" items={scenario.uncertainties} />
                </div>
              )}

              <button
                type="button"
                disabled={isGeneratingPlan}
                onClick={() => onBuildActionPlan(scenario)}
                className="sv-gold-btn mt-4 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold disabled:opacity-50"
              >
                <ListChecks className="h-3.5 w-3.5" />
                {isGeneratingPlan ? 'Building Plan...' : 'Build My Action Plan'}
              </button>
            </article>
          );
        })}
      </div>
    </div>
  );
}

import { useMemo, useState } from 'react';
import { LABS, type LabDefinition } from '../labs/definitions';
import type { LabProgressMap } from '../sim/storage';
import type { LabSnapshot } from '../types';

/** Compact horizontal lab selector chips (replaces the tall 340px sidebar list). */
export function LabList({
  progress,
  activeLabId,
  onSelect,
}: {
  progress: LabProgressMap;
  activeLabId: string | null;
  onSelect: (lab: LabDefinition) => void;
}) {
  const passed = LABS.filter((l) => progress[l.id]?.passed).length;
  return (
    <div
      className="flex items-center gap-1.5 min-w-0 overflow-x-auto labs-chiprow"
      role="group"
      aria-label="Guided labs"
    >
      <span className="mono text-[11px] text-[var(--muted)] shrink-0 pr-0.5" title={`${passed} of ${LABS.length} labs passed`}>
        Labs {passed}/{LABS.length}
      </span>
      {LABS.map((lab, i) => {
        const done = progress[lab.id]?.passed;
        const active = activeLabId === lab.id;
        return (
          <button
            key={lab.id}
            type="button"
            onClick={() => onSelect(lab)}
            title={`${lab.title}${done ? ' (passed)' : ''}`}
            aria-pressed={active}
            className={`shrink-0 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
              active
                ? 'border-cyan-400 bg-cyan-400/10 text-[var(--text)]'
                : done
                  ? 'border-emerald-400/40 bg-emerald-400/10 text-emerald-300'
                  : 'border-[var(--line)] bg-[var(--surface)] text-[var(--muted)]'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                done ? 'bg-emerald-400' : active ? 'bg-cyan-400' : 'bg-[var(--muted)] opacity-50'
              }`}
            />
            <span className="truncate max-w-[150px]">
              {i + 1}. {lab.title}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** One-row lab status bar with collapsible objectives/steps/checks details. */
export function LabPanel({
  lab,
  snapshot,
  onReset,
  onPass,
  onBackToList,
}: {
  lab: LabDefinition;
  snapshot: LabSnapshot | null;
  onReset: () => void;
  onPass: () => void;
  onBackToList: () => void;
}) {
  const [open, setOpen] = useState(false);

  const results = useMemo(() => {
    if (!snapshot) return lab.checks.map((c) => ({ ...c, ok: false }));
    return lab.checks.map((c) => ({ ...c, ok: c.check(snapshot) }));
  }, [lab, snapshot]);

  const passedCount = results.filter((r) => r.ok).length;
  const allPassed = passedCount === results.length;
  const nextHint = results.find((r) => !r.ok)?.hint;

  const btn =
    'px-2 py-1 rounded-lg text-[11px] font-semibold border border-[var(--line)] bg-[var(--panel)] hover:border-[var(--accent-border)]';

  return (
    <div className="min-w-0 flex-1">
      {/* Compact status row — the only permanently visible part */}
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 py-0.5">
        <span className="text-[10px] tracking-[0.08em] text-[var(--accent-text)] font-bold shrink-0">ASSESSMENT</span>
        <span className="font-semibold text-[13px] truncate max-w-[260px]" title={lab.title}>
          {lab.title}
        </span>

        {/* Check dots: instant pass/fail feedback without opening details */}
        <span
          className="flex items-center gap-1 shrink-0"
          role="img"
          aria-label={`${passedCount} of ${results.length} checks passed`}
        >
          {results.map((r) => (
            <span
              key={r.id}
              title={`${r.ok ? 'Pass' : 'Incomplete'} — ${r.label}`}
              className={`w-2 h-2 rounded-full ${r.ok ? 'bg-emerald-400' : 'bg-[var(--line)]'}`}
            />
          ))}
          <span className="mono text-[11px] text-[var(--muted)] pl-0.5">
            {passedCount}/{results.length}
          </span>
        </span>

        <span
          className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border shrink-0 ${
            allPassed
              ? 'border-emerald-400/40 text-emerald-300 bg-emerald-400/10'
              : 'border-yellow-400/30 text-yellow-200 bg-yellow-400/10'
          }`}
        >
          {allPassed ? 'All checks pass' : 'In progress'}
        </span>

        <div className="ml-auto flex flex-wrap items-center gap-1.5 shrink-0">
          <button type="button" onClick={onReset} className={btn}>
            Reset
          </button>
          <button
            type="button"
            disabled={!allPassed}
            onClick={onPass}
            className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-cyan-400 text-black disabled:opacity-40"
          >
            Mark passed
          </button>
          <button type="button" onClick={onBackToList} className={btn} title="Deselect this lab">
            Close
          </button>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            className={btn}
          >
            {open ? 'Hide details ▴' : 'Objectives & steps ▾'}
          </button>
        </div>
      </div>

      {/* Inline next-check hint — always visible while working */}
      {!allPassed && nextHint && !open && (
        <p className="text-[11px] text-[var(--accent-text)] truncate" title={nextHint}>
          Next: {nextHint}
        </p>
      )}

      {/* Collapsible details — only on demand, never by default */}
      {open && (
        <div className="grid gap-x-4 gap-y-2 md:grid-cols-3 pt-2 pb-1 mt-1 border-t border-[var(--line)]">
          <div className="min-w-0">
            <h3 className="font-semibold text-[12px]">Objectives</h3>
            <ul className="mt-1 space-y-0.5 text-[11px] text-[var(--muted)]">
              {lab.objectives.map((o) => (
                <li key={o} className="truncate" title={o}>
                  • {o}
                </li>
              ))}
            </ul>
          </div>
          <div className="min-w-0">
            <h3 className="font-semibold text-[12px]">Steps</h3>
            <ol className="mt-1 space-y-0.5 text-[11px] text-[var(--muted)] list-decimal pl-4">
              {lab.steps.map((step) => (
                <li key={step} className="truncate" title={step}>
                  {step}
                </li>
              ))}
            </ol>
          </div>
          <div className="min-w-0">
            <h3 className="font-semibold text-[12px]">Checks</h3>
            <div className="mt-1 space-y-1">
              {results.map((r) => (
                <div
                  key={r.id}
                  className={`text-[11px] px-2 py-1 rounded-md border ${
                    r.ok
                      ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200'
                      : 'border-[var(--line)] bg-[var(--surface)] text-[var(--muted)]'
                  }`}
                >
                  <span className="font-semibold">{r.ok ? 'Pass' : 'Incomplete'}</span> — {r.label}
                </div>
              ))}
              {!allPassed && nextHint && (
                <p className="text-[11px] text-[var(--accent-text)]">Hint: {nextHint}</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

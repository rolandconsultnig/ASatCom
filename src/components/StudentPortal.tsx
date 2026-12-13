import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { LABS } from '../labs/definitions';
import { listAssignments, listQuizzes, getStudentSubmission, getBestAttempt, isAssignmentAccepting } from '../classroom/store';
import type { PortalModuleId } from '../lms/enterprise';
import { getLmsOpsSnapshot, listLiveSessions } from '../lms/store';
import { PLATFORM_BLURBS, PLATFORM_VIEW } from '../sim/constants';
import type { LabProgressMap } from '../sim/storage';
import type { AppMode, Platform } from '../types';
import { LearningPlatform, type LmsTab } from './LearningPlatform';
import { EntKpi, EntStatus, PortalModuleHeader, PortalNav } from './PortalChrome';
import { ProfileForm } from './ProfileForm';
import { StudentClassroom } from './StudentClassroom';
import { ThemeToggle } from './ThemeToggle';

const PLATFORMS: Platform[] = ['Evolution', 'Velocity', 'Dialog'];

export function StudentPortal({
  platform,
  mode,
  progress,
  onPlatform,
  onMode,
  onEnterTrainer,
  onLogout,
}: {
  platform: Platform;
  mode: AppMode | null;
  progress: LabProgressMap;
  onPlatform: (p: Platform) => void;
  onMode: (m: AppMode) => void;
  onEnterTrainer: () => void;
  onLogout: () => void;
}) {
  const { user, has, saveProfile } = useAuth();
  const [tab, setTab] = useState<PortalModuleId>('home');
  const [opsTick, setOpsTick] = useState(0);

  useEffect(() => {
    document.documentElement.setAttribute('data-platform', platform);
  }, [platform]);

  useEffect(() => {
    if (tab === 'home') setOpsTick((t) => t + 1);
  }, [tab]);

  if (!user) return null;

  const passed = LABS.filter((l) => progress[l.id]?.passed).length;
  const canSandbox = has('sandbox:enter');
  const canLabs = has('labs:enter');
  const canEnter = has('trainer:enter') && mode && ((mode === 'sandbox' && canSandbox) || (mode === 'labs' && canLabs));

  const lmsTab: LmsTab =
    tab === 'discussion' ? 'discussion' : tab === 'lectures' ? 'lectures' : 'library';

  const ops = useMemo(() => getLmsOpsSnapshot(user), [user.id, opsTick]);
  const liveNow = useMemo(() => listLiveSessions().filter((s) => s.status === 'live'), [opsTick]);
  const dueWork = useMemo(() => {
    const asgs = listAssignments(user).filter((a) => a.status === 'published');
    return asgs.map((a) => {
      const sub = getStudentSubmission(user, a.id);
      const open = isAssignmentAccepting(a);
      return { a, sub, open, overdue: open && new Date(a.dueAt).getTime() < Date.now() };
    });
  }, [user.id, opsTick]);
  const quizStats = useMemo(() => {
    const quizzes = listQuizzes(user).filter((q) => q.status === 'published' || q.status === 'closed');
    let passedQ = 0;
    quizzes.forEach((q) => {
      const best = getBestAttempt(user, q.id);
      if (best?.passed) passedQ += 1;
    });
    return { total: quizzes.length, passedQ };
  }, [user.id, opsTick]);

  const readiness = Math.round(
    ((ops.articlesRead / Math.max(1, ops.libraryPublished)) * 25 +
      (ops.lecturesDone / Math.max(1, ops.lecturesPublished)) * 25 +
      (passed / Math.max(1, LABS.length)) * 30 +
      (quizStats.passedQ / Math.max(1, quizStats.total)) * 20) *
      10,
  ) / 10;

  const nav = [
    { id: 'home' as const, show: true },
    { id: 'library' as const, show: has('lms:view') },
    { id: 'discussion' as const, show: has('lms:view') },
    { id: 'lectures' as const, show: has('lms:view') },
    { id: 'classroom' as const, show: has('classroom:view') },
    { id: 'trainer' as const, show: has('trainer:enter') },
    { id: 'profile' as const, show: has('profile:edit') },
  ];

  return (
    <div className="student-portal plat-shell min-h-screen" data-platform={platform}>
      <div className="portal-page">
        <div className="portal-page__chrome">
          <div>
            <div className="text-[11px] tracking-[0.18em] text-[var(--accent-text)] font-semibold">
              ALPHA NICHI · LEARNING OPERATIONS
            </div>
            <h1 className="plat-title text-[clamp(24px,4vw,34px)] font-bold">{user.profile.fullName}</h1>
            <p className="portal-page__chrome-meta text-[13px] text-[var(--muted)]">
              {user.profile.cohort} · @{user.username} · Student role · Readiness {readiness}%
            </p>
          </div>
          <div className="portal-page__actions">
            {liveNow.length > 0 && (
              <button type="button" className="lms-live-badge is-live" onClick={() => setTab('lectures')}>
                LIVE NOW · JOIN
              </button>
            )}
            <ThemeToggle compact />
            <button
              type="button"
              onClick={onLogout}
              className="px-3.5 py-2 rounded-lg border border-[var(--line)] bg-[var(--panel)] text-[13px] font-semibold"
            >
              Sign out
            </button>
          </div>
        </div>

        <PortalNav items={nav} active={tab} onChange={setTab} />

        {tab === 'home' && (
          <div className="space-y-4">
            <PortalModuleHeader moduleId="home" />
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <EntKpi label="Cohort readiness" value={`${readiness}%`} hint="KB + studio + labs + quizzes" tone={readiness >= 70 ? 'ok' : 'warn'} />
              <EntKpi label="KB articles read" value={`${ops.articlesRead}/${ops.libraryPublished}`} onClick={() => setTab('library')} />
              <EntKpi label="Lecture packages done" value={`${ops.lecturesDone}/${ops.lecturesPublished}`} onClick={() => setTab('lectures')} />
              <EntKpi
                label="Guided labs passed"
                value={has('progress:view_own') ? `${passed}/${LABS.length}` : '—'}
                onClick={() => setTab('trainer')}
                tone={passed === LABS.length ? 'ok' : 'default'}
              />
              <EntKpi label="Forum open threads" value={ops.threadsOpen} hint={`${ops.threadsResolved} resolved`} onClick={() => setTab('discussion')} />
              <EntKpi label="Live classroom" value={ops.liveNow > 0 ? 'ON AIR' : ops.liveScheduled} hint={ops.liveNow > 0 ? 'Join Learning Studio' : 'scheduled'} tone={ops.liveNow > 0 ? 'live' : 'default'} onClick={() => setTab('lectures')} />
              <EntKpi label="Assessments" value={`${dueWork.filter((d) => !d.sub).length} open`} hint={`${quizStats.passedQ}/${quizStats.total} quizzes passed`} onClick={() => setTab('classroom')} />
              <EntKpi label="Bookmarks" value={ops.bookmarks} hint="Field reference docs" onClick={() => setTab('library')} />
            </div>

            <div className="grid lg:grid-cols-2 gap-4">
              <section className="card p-4 space-y-3">
                <div className="flex justify-between gap-2 items-center">
                  <h3 className="font-bold text-[15px]">Work queue · Assessments</h3>
                  <button type="button" className="text-[12px] underline text-[var(--accent-text)]" onClick={() => setTab('classroom')}>
                    Open ASM-04
                  </button>
                </div>
                {dueWork.length === 0 && <p className="text-[13px] text-[var(--muted)]">No published work orders.</p>}
                {dueWork.map(({ a, sub, open, overdue }) => (
                  <div key={a.id} className="rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2.5">
                    <div className="flex flex-wrap justify-between gap-2">
                      <div className="font-semibold text-[13px]">{a.title}</div>
                      {sub ? (
                        <EntStatus label={sub.score != null ? `GRADED ${sub.score}` : 'SUBMITTED'} tone={sub.score != null ? 'ok' : 'neutral'} />
                      ) : overdue ? (
                        <EntStatus label="OVERDUE" tone="bad" />
                      ) : open ? (
                        <EntStatus label="DUE" tone="warn" />
                      ) : (
                        <EntStatus label="CLOSED" tone="neutral" />
                      )}
                    </div>
                    <div className="text-[11px] text-[var(--muted)] mono mt-1">Due {new Date(a.dueAt).toLocaleString()} · max {a.maxScore}</div>
                  </div>
                ))}
              </section>

              <section className="card p-4 space-y-3">
                <h3 className="font-bold text-[15px]">Mandatory continuum</h3>
                <ol className="space-y-2 text-[13px]">
                  {[
                    { ok: ops.articlesRead >= 2, label: 'Read ≥2 Knowledge Base articles', go: () => setTab('library') },
                    { ok: ops.lecturesDone >= 1, label: 'Complete ≥1 Learning Studio package', go: () => setTab('lectures') },
                    { ok: dueWork.every((d) => d.sub || !d.open), label: 'Clear open assessment work orders', go: () => setTab('classroom') },
                    { ok: passed >= 1, label: 'Pass at least one guided lab in NMS Lab Console', go: () => setTab('trainer') },
                  ].map((step) => (
                    <li key={step.label}>
                      <button type="button" className="w-full text-left flex gap-2 items-start" onClick={step.go}>
                        <EntStatus label={step.ok ? 'DONE' : 'TODO'} tone={step.ok ? 'ok' : 'warn'} />
                        <span className={step.ok ? 'text-[var(--muted)] line-through' : ''}>{step.label}</span>
                      </button>
                    </li>
                  ))}
                </ol>
                {liveNow[0] && (
                  <button type="button" className="lms-btn lms-btn--danger w-full" onClick={() => setTab('lectures')}>
                    Join live session — {liveNow[0].title}
                  </button>
                )}
              </section>
            </div>

            {has('progress:view_own') && (
              <section className="card p-4 space-y-3">
                <h3 className="font-bold text-[15px]">Lab competency ledger</h3>
                <div className="space-y-2">
                  {LABS.map((lab, i) => {
                    const done = progress[lab.id]?.passed;
                    return (
                      <div key={lab.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2.5">
                        <div>
                          <div className="text-[11px] text-[var(--muted2)] mono">LAB-{String(i + 1).padStart(2, '0')} · {lab.id}</div>
                          <div className="font-semibold text-[14px]">{lab.title}</div>
                        </div>
                        <EntStatus label={done ? 'PASSED' : 'NOT PASSED'} tone={done ? 'ok' : 'warn'} />
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        )}

        {(tab === 'library' || tab === 'discussion' || tab === 'lectures') && (
          <LearningPlatform initialTab={lmsTab} />
        )}

        {tab === 'classroom' && has('classroom:view') && <StudentClassroom />}

        {tab === 'profile' && has('profile:edit') && (
          <div className="space-y-4">
            <PortalModuleHeader moduleId="profile" />
            <ProfileForm initial={user.profile} onSave={saveProfile} />
          </div>
        )}

        {tab === 'trainer' && (
          <div className="space-y-4">
            <PortalModuleHeader
              moduleId="trainer"
              actions={
                <button type="button" className="lms-btn lms-btn--primary" disabled={!canEnter} onClick={onEnterTrainer}>
                  Launch workbench
                </button>
              }
            />
            <section className="card p-4 space-y-4">
              <div className="grid sm:grid-cols-3 gap-2 text-[12px]">
                <div className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-3">
                  <div className="text-[var(--muted)]">Pre-gate · KB</div>
                  <div className="font-semibold mt-1">{ops.articlesRead >= 1 ? 'Ready' : 'Read ≥1 article first'}</div>
                </div>
                <div className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-3">
                  <div className="text-[var(--muted)]">Platform skin</div>
                  <div className="font-semibold mt-1">{platform}</div>
                </div>
                <div className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-3">
                  <div className="text-[var(--muted)]">Mode</div>
                  <div className="font-semibold mt-1">{mode ?? 'Not selected'}</div>
                </div>
              </div>
              <div>
                <h3 className="text-[13px] font-semibold text-[var(--muted)] uppercase tracking-wide">Hub platform</h3>
                <div className="mt-2 grid gap-2 sm:grid-cols-3">
                  {PLATFORMS.map((p) => {
                    const v = PLATFORM_VIEW[p];
                    return (
                      <button
                        key={p}
                        type="button"
                        data-plat={p}
                        onClick={() => onPlatform(p)}
                        className={`plat-landing-card text-left border p-3 ${platform === p ? 'is-selected' : ''}`}
                        style={{ borderRadius: 'var(--radius-chrome)' }}
                      >
                        <div className="flex items-center gap-2 relative z-[1]">
                          <span className={`plat-mark w-8 h-8 flex items-center justify-center text-[10px] font-bold ${platform === p ? 'is-live' : ''}`}>{v.mark}</span>
                          <div>
                            <div className="font-bold text-[14px]">{v.product}</div>
                            <div className="text-[10px] text-[var(--accent-text)]">{v.suite}</div>
                          </div>
                        </div>
                        <p className="text-[11px] text-[var(--muted)] mt-2 relative z-[1]">{PLATFORM_BLURBS[p]}</p>
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <h3 className="text-[13px] font-semibold text-[var(--muted)] uppercase tracking-wide">Execution mode</h3>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    disabled={!canSandbox}
                    onClick={() => onMode('sandbox')}
                    className={`text-left rounded-xl border p-3 disabled:opacity-40 ${
                      mode === 'sandbox' ? 'border-[var(--accent)] bg-[var(--accent-dim)]' : 'border-[var(--line)] bg-[var(--surface)]'
                    }`}
                  >
                    <div className="font-bold text-[14px]">Sandbox · unrestricted NOC drill</div>
                    <p className="text-[11px] text-[var(--muted)] mt-1">Practice without assessment gates</p>
                  </button>
                  <button
                    type="button"
                    disabled={!canLabs}
                    onClick={() => onMode('labs')}
                    className={`text-left rounded-xl border p-3 disabled:opacity-40 ${
                      mode === 'labs' ? 'border-[var(--accent)] bg-[var(--accent-dim)]' : 'border-[var(--line)] bg-[var(--surface)]'
                    }`}
                  >
                    <div className="font-bold text-[14px]">Guided labs · assessed</div>
                    <p className="text-[11px] text-[var(--muted)] mt-1">Pass/fail competency runs</p>
                  </button>
                </div>
              </div>
              <button
                type="button"
                disabled={!canEnter}
                onClick={onEnterTrainer}
                className="px-5 py-2.5 rounded-xl bg-[var(--accent)] text-black text-[14px] font-semibold disabled:opacity-40"
              >
                Launch NMS Lab Console
              </button>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { PERMISSION_LABELS, ROLE_PERMISSIONS, type Permission, type Role } from '../auth/acl';
import { useAuth } from '../auth/AuthContext';
import { listAssignments, listQuizzes, listSubmissions } from '../classroom/store';
import { LABS } from '../labs/definitions';
import type { PortalModuleId } from '../lms/enterprise';
import { getLmsOpsSnapshot, listLiveSessions, listThreads } from '../lms/store';
import { PLATFORM_BLURBS, PLATFORM_VIEW } from '../sim/constants';
import { inputCls } from '../sim/helpers';
import { clearLabProgress, loadAllStudentProgress, type LabProgressMap } from '../sim/storage';
import type { AppMode, Platform } from '../types';
import { FacultyClassroom } from './FacultyClassroom';
import { Field } from './Field';
import { LearningPlatform, type LmsTab } from './LearningPlatform';
import { EntKpi, EntStatus, PortalModuleHeader, PortalNav } from './PortalChrome';
import { ProfileForm } from './ProfileForm';
import { ThemeToggle } from './ThemeToggle';

const PLATFORMS: Platform[] = ['Evolution', 'Velocity', 'Dialog'];
const ALL_PERMS = Object.keys(PERMISSION_LABELS) as Permission[];

export function FacultyPortal({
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
  const { user, users, has, saveProfile, createUser, patchUser, refreshUsers } = useAuth();

  useEffect(() => {
    document.documentElement.removeAttribute('data-platform');
  }, []);

  const [tab, setTab] = useState<PortalModuleId>('home');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [form, setForm] = useState({
    username: '',
    password: '',
    role: 'student' as Role,
    fullName: '',
    email: '',
    cohort: '2026 Cohort A',
  });
  const [msg, setMsg] = useState('');
  const [rosterTick, setRosterTick] = useState(0);

  const students = useMemo(() => users.filter((u) => u.role === 'student'), [users]);
  const selected = users.find((u) => u.id === selectedId) ?? null;
  const rosterProgress = useMemo(
    () => (user ? loadAllStudentProgress(user, students.map((s) => s.id)) : {}),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [students, rosterTick, user],
  );
  const canViewAllProgress = has('progress:view_all');

  const ops = useMemo(() => (user ? getLmsOpsSnapshot(user) : null), [user, tab]);
  const openForum = useMemo(() => listThreads().filter((t) => !t.resolved).length, [tab]);
  const ungraded = useMemo(() => {
    if (!user) return 0;
    let n = 0;
    listAssignments(user).forEach((a) => {
      listSubmissions(user, a.id).forEach((s) => {
        if (s.score == null) n += 1;
      });
    });
    return n;
  }, [tab, rosterTick, user]);
  const liveNow = useMemo(() => listLiveSessions().filter((s) => s.status === 'live'), [tab]);

  if (!user) return null;

  const create = async () => {
    const result = await createUser(form);
    setMsg(result.ok ? `Provisioned ${form.role}: ${form.username}` : result.error || 'Create failed.');
    if (result.ok) {
      setForm({ username: '', password: '', role: 'student', fullName: '', email: '', cohort: '2026 Cohort A' });
      refreshUsers();
      setRosterTick((t) => t + 1);
    }
  };

  const togglePerm = async (perm: Permission) => {
    if (!selected) return;
    const next = selected.permissions.includes(perm)
      ? selected.permissions.filter((p) => p !== perm)
      : [...selected.permissions, perm];
    const result = await patchUser(selected.id, { permissions: next });
    setMsg(result.ok ? `ACL updated for ${selected.username}` : result.error || 'ACL update failed.');
    refreshUsers();
  };

  const resetRoleAcl = async (role: Role) => {
    if (!selected) return;
    const result = await patchUser(selected.id, { role, permissions: ROLE_PERMISSIONS[role] });
    setMsg(result.ok ? `Role set to ${role} with default ACL` : result.error || 'Update failed.');
    refreshUsers();
  };

  const resetProgress = (studentId: string) => {
    if (!has('progress:reset')) {
      setMsg('ACL denied: progress:reset');
      return;
    }
    clearLabProgress(user, studentId);
    setRosterTick((t) => t + 1);
    setMsg('Student lab progress reset.');
  };

  const lmsTab: LmsTab =
    tab === 'discussion' ? 'discussion' : tab === 'lectures' ? 'lectures' : 'library';

  const nav = [
    { id: 'home' as const, show: true },
    { id: 'library' as const, show: has('lms:view') },
    { id: 'discussion' as const, show: has('lms:view') },
    { id: 'lectures' as const, show: has('lms:view') },
    { id: 'classroom' as const, show: has('classroom:view') },
    { id: 'roster' as const, show: has('users:view') || has('users:manage') },
    { id: 'trainer' as const, show: has('trainer:enter') },
    { id: 'profile' as const, show: has('profile:edit') },
  ];

  return (
    <div className="faculty-portal">
      <div className="portal-page">
        <div className="portal-page__chrome">
          <div>
            <div className="faculty-eyebrow">Faculty control plane · Learning operations</div>
            <h1 className="faculty-title text-[clamp(24px,4vw,34px)] font-bold">{user.profile.fullName}</h1>
            <p className="portal-page__chrome-meta text-[13px] text-[var(--muted)]">
              @{user.username} · {students.length} enrolled students · {listQuizzes(user).length} quizzes · {listAssignments(user).length} work orders
            </p>
          </div>
          <div className="portal-page__actions">
            {liveNow.length > 0 && <span className="lms-live-badge is-live">ON AIR</span>}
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

        {msg && (
          <div
            className="card px-4 py-3 text-[13px] mb-4"
            style={{
              color: 'var(--faculty-accent-text)',
              borderColor: 'var(--faculty-accent-border)',
              background: 'var(--faculty-accent-dim)',
            }}
          >
            {msg}
          </div>
        )}

        <PortalNav items={nav} active={tab} onChange={setTab} />

        {tab === 'home' && ops && (
          <div className="space-y-4">
            <PortalModuleHeader moduleId="home" />
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <EntKpi label="Enrolled students" value={students.length} onClick={() => setTab('roster')} />
              <EntKpi label="Ungraded submissions" value={ungraded} tone={ungraded > 0 ? 'warn' : 'ok'} onClick={() => setTab('classroom')} />
              <EntKpi label="Forum backlog" value={openForum} hint="open threads" onClick={() => setTab('discussion')} />
              <EntKpi label="Live classroom" value={ops.liveNow > 0 ? 'ON AIR' : ops.liveScheduled} tone={ops.liveNow > 0 ? 'live' : 'default'} onClick={() => setTab('lectures')} />
              <EntKpi label="KB catalog" value={ops.libraryPublished} onClick={() => setTab('library')} />
              <EntKpi label="Studio packages" value={ops.lecturesPublished} onClick={() => setTab('lectures')} />
              <EntKpi label="Assessments live" value={listAssignments(user).filter((a) => a.status === 'published').length} onClick={() => setTab('classroom')} />
              <EntKpi label="Quizzes published" value={listQuizzes(user).filter((q) => q.status === 'published').length} onClick={() => setTab('classroom')} />
            </div>
            <section className="card p-4">
              <h3 className="font-bold text-[15px]">Instructor runbook</h3>
              <ol className="mt-3 space-y-2 text-[13px] text-[var(--muted)] list-decimal pl-5">
                <li>Publish / update Knowledge Base SOPs before the lab day.</li>
                <li>Schedule Learning Studio live session and Go live at start time.</li>
                <li>Triage Cohort Forum — resolve with evidence, pin SOPs.</li>
                <li>Release Assessments work orders &amp; quizzes; grade the markbook.</li>
                <li>Monitor People &amp; Access ACL; reset lab progress only when authorized.</li>
              </ol>
              <div className="flex flex-wrap gap-2 mt-4">
                <button type="button" className="lms-btn lms-btn--primary" onClick={() => setTab('lectures')}>Open Learning Studio</button>
                <button type="button" className="lms-btn" onClick={() => setTab('classroom')}>Open Assessments</button>
                <button type="button" className="lms-btn" onClick={() => setTab('roster')}>Open People &amp; ACL</button>
              </div>
            </section>
          </div>
        )}

        {(tab === 'library' || tab === 'discussion' || tab === 'lectures') && (
          <LearningPlatform initialTab={lmsTab} />
        )}

        {tab === 'classroom' && has('classroom:view') && (
          <div className="space-y-3">
            <PortalModuleHeader moduleId="classroom" />
            <FacultyClassroom />
          </div>
        )}

        {tab === 'roster' && (
          <div className="space-y-4">
            <PortalModuleHeader moduleId="roster" />
            <div className="grid lg:grid-cols-2 gap-4">
              <section className="card p-4 space-y-3">
                <h2 className="font-bold text-[16px]">Enrollment roster</h2>
                {!has('users:view') && <p className="text-[12px] text-[var(--bad-text)]">ACL denied: users:view</p>}
                {has('users:view') && (
                  <div className="space-y-2 max-h-[420px] overflow-y-auto">
                    {students.map((s) => {
                      const prog = rosterProgress[s.id] || {};
                      const passed = LABS.filter((l) => prog[l.id]?.passed).length;
                      return (
                        <div
                          key={s.id}
                          className={`rounded-xl border px-3 py-3 ${
                            selectedId === s.id
                              ? 'border-[var(--faculty-accent-border)] bg-[var(--faculty-accent-dim)]'
                              : 'border-[var(--line)] bg-[var(--surface)]'
                          }`}
                        >
                          <button type="button" className="w-full text-left" onClick={() => setSelectedId(s.id)}>
                            <div className="flex flex-wrap justify-between gap-2">
                              <div>
                                <div className="font-semibold text-[14px]">{s.profile.fullName}</div>
                                <div className="text-[12px] text-[var(--muted)]">
                                  @{s.username} · {s.profile.cohort} · {s.active ? 'Active' : 'Disabled'}
                                </div>
                              </div>
                              <div className="mono text-[12px]">
                                {canViewAllProgress ? `${passed}/${LABS.length} labs` : '—'}
                              </div>
                            </div>
                          </button>
                          {has('progress:reset') && canViewAllProgress && (
                            <button
                              type="button"
                              onClick={() => resetProgress(s.id)}
                              className="mt-2 text-[12px] underline"
                              style={{ color: 'var(--faculty-accent-text)' }}
                            >
                              Reset lab ledger
                            </button>
                          )}
                        </div>
                      );
                    })}
                    {students.length === 0 && <p className="text-[13px] text-[var(--muted)]">No students provisioned.</p>}
                  </div>
                )}
              </section>

              <section className="card p-4 space-y-3">
                <h2 className="font-bold text-[16px]">Provision account</h2>
                {!has('users:manage') && <p className="text-[12px] text-[var(--bad-text)]">ACL denied: users:manage</p>}
                {has('users:manage') && (
                  <>
                    <div className="grid sm:grid-cols-2 gap-3">
                      <Field label="Username"><input className={inputCls()} value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} /></Field>
                      <Field label="Password (min 8)">
                        <input className={inputCls()} type="password" minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
                      </Field>
                      <Field label="Full name"><input className={inputCls()} value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></Field>
                      <Field label="Email"><input className={inputCls()} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
                      <Field label="Role">
                        <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
                          <option value="student">Student</option>
                          <option value="faculty">Faculty</option>
                        </select>
                      </Field>
                      <Field label="Cohort"><input className={inputCls()} value={form.cohort} onChange={(e) => setForm({ ...form, cohort: e.target.value })} /></Field>
                    </div>
                    <button type="button" onClick={create} className="btn-faculty px-4 py-2.5 text-[13px]">
                      Provision user
                    </button>
                  </>
                )}
              </section>

              {selected && has('users:manage') && (
                <section className="card p-4 space-y-3 lg:col-span-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-bold text-[16px]">Permission matrix · @{selected.username}</h2>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={() => resetRoleAcl('student')} className="px-3 py-1.5 rounded-lg border border-[var(--line)] text-[12px] font-semibold">
                        Apply student template
                      </button>
                      <button type="button" onClick={() => resetRoleAcl('faculty')} className="px-3 py-1.5 rounded-lg border border-[var(--line)] text-[12px] font-semibold">
                        Apply faculty template
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await patchUser(selected.id, { active: !selected.active });
                          refreshUsers();
                          setMsg(`${selected.username} ${selected.active ? 'disabled' : 'enabled'}.`);
                        }}
                        className="px-3 py-1.5 rounded-lg border border-[var(--line)] text-[12px] font-semibold"
                      >
                        {selected.active ? 'Disable' : 'Enable'}
                      </button>
                    </div>
                  </div>
                  <p className="text-[12px] text-[var(--muted)]">Role: {selected.role} · Toggle entitlements below.</p>
                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {ALL_PERMS.map((perm) => {
                      const on = selected.permissions.includes(perm);
                      return (
                        <label
                          key={perm}
                          className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-[12px] cursor-pointer ${
                            on ? 'border-[var(--faculty-accent-border)] bg-[var(--faculty-accent-dim)]' : 'border-[var(--line)] bg-[var(--surface)]'
                          }`}
                        >
                          <input type="checkbox" className="mt-0.5" style={{ accentColor: 'var(--faculty-accent)' }} checked={on} onChange={() => togglePerm(perm)} />
                          <span>
                            <span className="font-semibold block">{PERMISSION_LABELS[perm]}</span>
                            <span className="mono text-[10px] text-[var(--muted2)]">{perm}</span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </section>
              )}
            </div>
          </div>
        )}

        {tab === 'profile' && has('profile:edit') && (
          <div className="space-y-4">
            <PortalModuleHeader moduleId="profile" />
            <ProfileForm initial={user.profile} onSave={saveProfile} />
          </div>
        )}

        {tab === 'trainer' && (
          <div className="space-y-4">
            <PortalModuleHeader moduleId="trainer" />
            <section className="card p-4 space-y-4">
              <p className="text-[12px] text-[var(--muted)]">
                Faculty workbench access for demo / validation. Prefer Learning Studio + Assessments for cohort delivery.
              </p>
              <div className="grid gap-2 sm:grid-cols-3">
                {PLATFORMS.map((p) => {
                  const v = PLATFORM_VIEW[p];
                  const suiteColor = p === 'Evolution' ? '#7e1fff' : p === 'Velocity' ? '#ff1a8c' : '#6001d2';
                  return (
                    <button
                      key={p}
                      type="button"
                      data-plat={p}
                      onClick={() => onPlatform(p)}
                      className={`plat-landing-card text-left border p-3 ${platform === p ? 'is-selected' : ''}`}
                      style={{ borderRadius: 12 }}
                    >
                      <div className="flex items-center gap-2 relative z-[1]">
                        <span className="w-8 h-8 flex items-center justify-center text-[10px] font-bold rounded-lg border" style={{ borderColor: suiteColor, color: suiteColor, background: 'rgba(0,0,0,0.25)' }}>
                          {v.mark}
                        </span>
                        <div>
                          <div className="font-bold text-[14px]">{v.product}</div>
                          <div className="text-[10px]" style={{ color: suiteColor }}>{v.suite}</div>
                        </div>
                      </div>
                      <p className="text-[11px] text-[var(--muted)] mt-2 relative z-[1]">{PLATFORM_BLURBS[p]}</p>
                    </button>
                  );
                })}
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <button type="button" onClick={() => onMode('sandbox')} className={`text-left rounded-xl border p-3 ${mode === 'sandbox' ? 'border-[var(--faculty-accent-border)] bg-[var(--faculty-accent-dim)]' : 'border-[var(--line)] bg-[var(--surface)]'}`}>
                  <div className="font-bold text-[14px]">Sandbox</div>
                </button>
                <button type="button" onClick={() => onMode('labs')} className={`text-left rounded-xl border p-3 ${mode === 'labs' ? 'border-[var(--faculty-accent-border)] bg-[var(--faculty-accent-dim)]' : 'border-[var(--line)] bg-[var(--surface)]'}`}>
                  <div className="font-bold text-[14px]">Guided labs</div>
                </button>
              </div>
              <div className="text-[12px] text-[var(--muted)] flex gap-2 items-center">
                <EntStatus label="LAB LEDGER" tone="neutral" />
                {LABS.filter((l) => progress[l.id]?.passed).length}/{LABS.length} on your account
              </div>
              <button type="button" disabled={!mode || !has('trainer:enter')} onClick={onEnterTrainer} className="btn-faculty px-5 py-2.5 text-[14px] disabled:opacity-40">
                Launch NMS Lab Console
              </button>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}

import { FormEvent, useState } from 'react';
import { APP_CONFIG } from '../config';
import { useAuth } from '../auth/AuthContext';
import { ThemeToggle } from './ThemeToggle';

export function LoginPage({ onBack }: { onBack?: () => void }) {
  const { login, register, bootstrapFaculty, users } = useAuth();
  const rosterEmpty = users.length === 0;
  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [cohort, setCohort] = useState('2026 Cohort A');
  const [setupCode, setSetupCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showDemo, setShowDemo] = useState(false);

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (rosterEmpty) {
        const result = await bootstrapFaculty({ username, password, fullName, email, setupCode });
        if (!result.ok) setError(result.error || 'Setup failed.');
        return;
      }
      if (tab === 'login') {
        const result = await login(username, password);
        if (!result.ok) setError(result.error || 'Sign-in failed.');
        return;
      }
      const result = await register({ username, password, fullName, email, cohort });
      if (!result.ok) setError(result.error || 'Registration failed.');
    } catch {
      setError('Authentication failed. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const fillDemo = (role: 'faculty' | 'student') => {
    if (role === 'faculty') {
      setUsername('lecturer');
      setPassword('faculty123');
    } else {
      setUsername('student');
      setPassword('student123');
    }
    setTab('login');
    setError('');
    setShowDemo(false);
  };

  return (
    <div className="auth-shell">
      <aside className="auth-shell__brand">
        <div className="auth-shell__brand-top">
          {onBack ? (
            <button type="button" className="auth-shell__back" onClick={onBack}>
              ← Event page
            </button>
          ) : (
            <span className="auth-shell__eyebrow">Secure access</span>
          )}
        </div>

        <div className="auth-shell__brand-body">
          <p className="auth-shell__org">Alpha Nichi Telecoms</p>
          <h1 className="auth-shell__title">Satellite Training Portal</h1>
          <p className="auth-shell__lede">
            Defence Space Administration, Nigeria — authorised student and faculty access for the 2026 programme.
          </p>

          <dl className="auth-shell__meta">
            <div>
              <dt>Programme</dt>
              <dd>Pre-live SatHub readiness</dd>
            </div>
            <div>
              <dt>Dates</dt>
              <dd>14–18 December 2026</dd>
            </div>
            <div>
              <dt>Access</dt>
              <dd>Student · Faculty (lecturer)</dd>
            </div>
          </dl>
        </div>

        <p className="auth-shell__brand-foot">
          Training simulation · v{APP_CONFIG.version} · passwords hashed on this device
        </p>
      </aside>

      <main className="auth-shell__panel">
        <header className="auth-shell__panel-head">
          <div>
            <p className="auth-shell__panel-kicker">Authentication</p>
            <h2 className="auth-shell__panel-title">
              {rosterEmpty
                ? 'First-run faculty setup'
                : tab === 'login'
                  ? 'Sign in to your account'
                  : 'Create a student account'}
            </h2>
          </div>
          <ThemeToggle compact />
        </header>

        {rosterEmpty && (
          <p className="text-[13px] text-[var(--muted)] mb-4">
            No accounts exist on this device. Create the first faculty account using the
            deployment setup code (<span className="mono">VITE_FACULTY_SETUP_CODE</span>).
            {!APP_CONFIG.facultySetupCode && (
              <>
                {' '}
                No setup code is configured in this build — rebuild with{' '}
                <span className="mono">VITE_FACULTY_SETUP_CODE</span> set, or enable{' '}
                <span className="mono">VITE_SEED_DEMO_ACCOUNTS</span> for a demo roster.
              </>
            )}
          </p>
        )}

        {!rosterEmpty && (
        <div className="auth-shell__tabs" role="tablist" aria-label="Authentication mode">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'login'}
            className={`auth-shell__tab ${tab === 'login' ? 'is-active' : ''}`}
            onClick={() => {
              setTab('login');
              setError('');
            }}
          >
            Sign in
          </button>
          {APP_CONFIG.allowSelfRegister && (
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'register'}
              className={`auth-shell__tab ${tab === 'register' ? 'is-active' : ''}`}
              onClick={() => {
                setTab('register');
                setError('');
              }}
            >
              Student register
            </button>
          )}
        </div>
        )}

        <form className="auth-shell__form" onSubmit={submit}>
          {(tab === 'register' || rosterEmpty) && (
            <div className="auth-shell__grid">
              <label className="auth-shell__field">
                <span>Full name</span>
                <input value={fullName} onChange={(e) => setFullName(e.target.value)} autoComplete="name" required />
              </label>
              <label className="auth-shell__field">
                <span>Email</span>
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
              </label>
            </div>
          )}

          <label className="auth-shell__field">
            <span>Username</span>
            <input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required />
          </label>

          <label className="auth-shell__field">
            <span>Password (min {APP_CONFIG.minPasswordLength})</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
              minLength={tab === 'register' ? APP_CONFIG.minPasswordLength : undefined}
              required
            />
          </label>

          {tab === 'register' && !rosterEmpty && (
            <label className="auth-shell__field">
              <span>Cohort</span>
              <input value={cohort} onChange={(e) => setCohort(e.target.value)} />
            </label>
          )}

          {rosterEmpty && (
            <label className="auth-shell__field">
              <span>Faculty setup code</span>
              <input
                type="password"
                value={setupCode}
                onChange={(e) => setSetupCode(e.target.value)}
                autoComplete="off"
                required
              />
            </label>
          )}

          {error && (
            <div className="auth-shell__error" role="alert">
              {error}
            </div>
          )}

          <button type="submit" className="auth-shell__submit" disabled={busy}>
            {busy
              ? 'Please wait…'
              : rosterEmpty
                ? 'Create faculty account'
                : tab === 'login'
                  ? 'Sign in'
                  : 'Create student account'}
          </button>
        </form>

        {APP_CONFIG.showDemoAccounts && !rosterEmpty && (
          <div className="auth-shell__assist">
            <button
              type="button"
              className="auth-shell__assist-toggle"
              aria-expanded={showDemo}
              onClick={() => setShowDemo((v) => !v)}
            >
              {showDemo ? 'Hide classroom demo accounts' : 'Use classroom demo accounts'}
            </button>
            {showDemo && (
              <div className="auth-shell__demo">
                <p>For training labs only. Credentials stay hashed on this device.</p>
                <div className="auth-shell__demo-actions">
                  <button type="button" onClick={() => fillDemo('faculty')}>
                    Fill faculty · lecturer
                  </button>
                  <button type="button" onClick={() => fillDemo('student')}>
                    Fill student · student
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

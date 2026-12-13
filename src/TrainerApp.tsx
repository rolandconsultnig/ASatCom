import { useCallback, useEffect, useMemo, useState } from 'react';
import Workbench from './App';
import { useAuth } from './auth/AuthContext';
import { BrandLanding } from './components/BrandLanding';
import { FacultyPortal } from './components/FacultyPortal';
import { LabList, LabPanel } from './components/LabRunner';
import { LoginPage } from './components/LoginPage';
import { StudentPortal } from './components/StudentPortal';
import { getLab, type LabDefinition } from './labs/definitions';
import {
  defaultMode,
  defaultPlatform,
  loadLabProgress,
  loadPrefs,
  markLabPassed,
  savePrefs,
  type LabProgressMap,
} from './sim/storage';
import type { AppMode, LabSnapshot, Platform } from './types';

export default function TrainerApp() {
  const { ready, user, has, logout } = useAuth();
  const prefs = useMemo(() => loadPrefs(), []);
  const [gate, setGate] = useState<'landing' | 'login'>('landing');
  const [platform, setPlatform] = useState<Platform>(() => prefs.platform || defaultPlatform());
  const [mode, setMode] = useState<AppMode | null>(() => prefs.mode ?? defaultMode());
  const [entered, setEntered] = useState(false);
  const [snapshot, setSnapshot] = useState<LabSnapshot | null>(null);
  const [activeLab, setActiveLab] = useState<LabDefinition | null>(null);
  const [resetToken, setResetToken] = useState(0);
  const [progress, setProgress] = useState<LabProgressMap>({});

  useEffect(() => {
    if (!user) {
      setEntered(false);
      setActiveLab(null);
      setProgress({});
      return;
    }
    setProgress(loadLabProgress(user.id));
  }, [user]);

  const persistShell = useCallback((next: { platform: Platform; mode: AppMode | null; entered: boolean }) => {
    savePrefs(next);
  }, []);

  const handlePlatform = (p: Platform) => {
    setPlatform(p);
    document.documentElement.setAttribute('data-platform', p);
    persistShell({ platform: p, mode, entered });
  };

  useEffect(() => {
    document.documentElement.setAttribute('data-platform', platform);
  }, [platform]);

  const handleMode = (m: AppMode) => {
    setMode(m);
    persistShell({ platform, mode: m, entered });
  };

  const enter = () => {
    if (!mode || !user || !has('trainer:enter')) return;
    if (mode === 'sandbox' && !has('sandbox:enter')) return;
    if (mode === 'labs' && !has('labs:enter')) return;
    setEntered(true);
    setActiveLab(null);
    persistShell({ platform, mode, entered: true });
  };

  const backToPortal = () => {
    setEntered(false);
    setActiveLab(null);
    if (user) setProgress(loadLabProgress(user.id));
    persistShell({ platform, mode, entered: false });
  };

  const handleLogout = () => {
    setEntered(false);
    setActiveLab(null);
    logout();
  };

  const startLab = (lab: LabDefinition) => {
    setActiveLab(lab);
    setResetToken((t) => t + 1);
  };

  const resetLab = () => {
    if (!activeLab) return;
    setResetToken((t) => t + 1);
  };

  const passLab = () => {
    if (!activeLab || !user || !has('labs:assess')) return;
    setProgress(markLabPassed(activeLab.id, user));
  };

  if (!ready) {
    return (
      <div className="min-h-screen grid place-items-center bg-[var(--bg)] text-[var(--text)]">
        <div className="text-center space-y-2">
          <div className="text-[11px] tracking-[0.18em] text-[var(--accent-text)] font-semibold">ALPHA NICHI</div>
          <p className="text-[14px] text-[var(--muted)]">Preparing secure classroom session…</p>
        </div>
      </div>
    );
  }

  if (!user) {
    if (gate === 'landing') {
      return <BrandLanding onEnter={() => setGate('login')} />;
    }
    return <LoginPage onBack={() => setGate('landing')} />;
  }

  if (!entered || !mode) {
    if (user.role === 'faculty') {
      return (
        <FacultyPortal
          platform={platform}
          mode={mode}
          progress={progress}
          onPlatform={handlePlatform}
          onMode={handleMode}
          onEnterTrainer={enter}
          onLogout={handleLogout}
        />
      );
    }
    return (
      <StudentPortal
        platform={platform}
        mode={mode}
        progress={progress}
        onPlatform={handlePlatform}
        onMode={handleMode}
        onEnterTrainer={enter}
        onLogout={handleLogout}
      />
    );
  }

  const labPreset = mode === 'labs' && activeLab ? activeLab.preset : null;

  return (
    <div className="lab-console bg-[var(--bg)]" data-platform={platform}>
      {mode === 'labs' && has('labs:enter') && (
        <div className="border-b border-[var(--line)] theme-header lab-console__labs">
          <div className="max-w-[1560px] mx-auto px-3 sm:px-5 py-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <LabList progress={progress} activeLabId={activeLab?.id ?? null} onSelect={startLab} />
            {activeLab ? (
              <LabPanel
                lab={getLab(activeLab.id) ?? activeLab}
                snapshot={snapshot}
                onReset={resetLab}
                onPass={passLab}
                onBackToList={() => setActiveLab(null)}
              />
            ) : (
              <p className="text-[12px] text-[var(--muted)]">
                Pick a lab above — its scenario loads in the workbench below and checks update live.
              </p>
            )}
          </div>
        </div>
      )}

      {mode === 'labs' && !has('labs:enter') && (
        <div className="max-w-[1560px] mx-auto px-3 sm:px-5 py-4">
          <div className="card p-4 text-[13px] text-[var(--bad-text)]">ACL denied: labs:enter</div>
        </div>
      )}

      {(mode === 'sandbox' ? has('sandbox:enter') : has('labs:enter')) && (
        <Workbench
          key={`${user.id}-${platform}-${mode}`}
          initialPlatform={platform}
          onSnapshot={setSnapshot}
          resetToken={resetToken}
          labPreset={labPreset}
          onBackToMenu={backToPortal}
        />
      )}
    </div>
  );
}

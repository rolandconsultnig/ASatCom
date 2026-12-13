/** Runtime config from Vite env (build-time). */

function boolEnv(value: string | undefined, fallback: boolean) {
  if (value == null || value === '') return fallback;
  return value === '1' || value.toLowerCase() === 'true' || value.toLowerCase() === 'yes';
}

export const APP_CONFIG = {
  name: import.meta.env.VITE_APP_NAME || 'Alpha Nichi SatHub Trainer',
  version: import.meta.env.VITE_APP_VERSION || '1.0.0',
  /** Show demo account fillers on the login screen (default on in dev, off in production builds). */
  showDemoAccounts: boolEnv(
    import.meta.env.VITE_SHOW_DEMO_ACCOUNTS,
    import.meta.env.DEV,
  ),
  /** Allow open student self-registration (default on). */
  allowSelfRegister: boolEnv(import.meta.env.VITE_ALLOW_SELF_REGISTER, true),
  /** Session lifetime in hours. */
  sessionTtlHours: Math.max(1, Number(import.meta.env.VITE_SESSION_TTL_HOURS) || 12),
  /** Minimum password length. */
  minPasswordLength: Math.max(8, Number(import.meta.env.VITE_MIN_PASSWORD_LENGTH) || 8),
  /**
   * Seed the built-in demo accounts (lecturer/student) on first boot.
   * Default ON in dev, OFF in production builds — deployers either set
   * VITE_SEED_DEMO_ACCOUNTS=true with VITE_SEED_*_PASSWORD overrides, or use
   * the first-run faculty setup gated by VITE_FACULTY_SETUP_CODE.
   */
  seedDemoAccounts: boolEnv(import.meta.env.VITE_SEED_DEMO_ACCOUNTS, import.meta.env.DEV),
  /** Optional per-deployment seed passwords (override documented defaults). */
  seedFacultyPassword: import.meta.env.VITE_SEED_FACULTY_PASSWORD || '',
  seedStudentPassword: import.meta.env.VITE_SEED_STUDENT_PASSWORD || '',
  /** Code required to create the first faculty account when the roster is empty. */
  facultySetupCode: import.meta.env.VITE_FACULTY_SETUP_CODE || '',
  /** Maximum quiz attempts per student per quiz. */
  maxQuizAttempts: Math.max(1, Number(import.meta.env.VITE_MAX_QUIZ_ATTEMPTS) || 5),
} as const;

export function isProductionBuild() {
  return import.meta.env.PROD;
}

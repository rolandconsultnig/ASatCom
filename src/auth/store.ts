import { APP_CONFIG } from '../config';
import { keyedDigest, randomToken } from '../lib/digest';
import { constantTimeEqual, hashPassword, isPasswordHash, verifyPassword } from '../lib/password';
import { storageGet, storageGetJson, storageRemove, storageSet, storageSetJson } from '../lib/safeStorage';
import { can, permissionsFor, type Actor, type Permission, type Role } from './acl';

export type UserProfile = {
  fullName: string;
  email: string;
  phone: string;
  department: string;
  cohort: string;
  bio: string;
};

export type AppUser = {
  id: string;
  username: string;
  /** PBKDF2 hash (`pbkdf2$…`) — never plaintext after migration. */
  passwordHash: string;
  /** Digest of the live session token — cleared on logout / password change. */
  sessionTokenHash?: string;
  role: Role;
  active: boolean;
  permissions: Permission[];
  profile: UserProfile;
  createdAt: string;
  updatedAt: string;
};

/** User object safe to hand to the UI layer — credential material stripped. */
export type PublicUser = Omit<AppUser, 'passwordHash' | 'sessionTokenHash'>;

export function toPublicUser(u: AppUser): PublicUser {
  const { passwordHash: _h, sessionTokenHash: _s, ...rest } = u;
  return rest;
}

/** @deprecated Legacy shape for migration only */
type LegacyUser = Omit<AppUser, 'passwordHash'> & { password?: string; passwordHash?: string };

export type SessionState = {
  userId: string;
  /** Unguessable token bound to the user record — blocks trivial session forgery. */
  token: string;
  expiresAt: number;
};

const USERS_KEY = 'sathub-trainer-users-v2';
const LEGACY_USERS_KEY = 'sathub-trainer-users-v1';
const SESSION_KEY = 'sathub-trainer-session-v2';
const LEGACY_SESSION_KEY = 'sathub-trainer-session-v1';
const LOGIN_GUARD_KEY = 'sathub-trainer-login-guard-v1';
const ACL_SCHEMA_KEY = 'sathub-trainer-acl-schema';
const ACL_SCHEMA_VERSION = 2;

const SESSION_DIGEST_SALT = 'sathub-session-binding-v1';

function now() {
  return new Date().toISOString();
}

function uid(prefix: string) {
  return `${prefix}_${randomToken(6)}`;
}

function sessionDigest(token: string) {
  return keyedDigest(SESSION_DIGEST_SALT, token);
}

function sessionTtlMs() {
  return APP_CONFIG.sessionTtlHours * 60 * 60 * 1000;
}

const USERNAME_RE = /^[a-z0-9._-]{3,32}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateUsername(username: string): string | null {
  if (!USERNAME_RE.test(username)) {
    return 'Username must be 3–32 chars: lowercase letters, digits, dot, underscore, hyphen.';
  }
  return null;
}

function validatePassword(password: string): string | null {
  if (!password || password.length < APP_CONFIG.minPasswordLength) {
    return `Password must be at least ${APP_CONFIG.minPasswordLength} characters.`;
  }
  return null;
}

function validateEmail(email: string): string | null {
  if (!email) return null;
  if (!EMAIL_RE.test(email)) return 'Email address looks invalid.';
  return null;
}

async function seedUsers(): Promise<AppUser[]> {
  if (!APP_CONFIG.seedDemoAccounts) return [];
  const stamped = now();
  const facultyPassword = APP_CONFIG.seedFacultyPassword || 'faculty123';
  const studentPassword = APP_CONFIG.seedStudentPassword || 'student123';
  const [facultyHash, studentHash] = await Promise.all([
    hashPassword(facultyPassword),
    hashPassword(studentPassword),
  ]);
  return [
    {
      id: 'faculty_demo',
      username: 'lecturer',
      passwordHash: facultyHash,
      role: 'faculty',
      active: true,
      permissions: permissionsFor('faculty'),
      profile: {
        fullName: 'Dr. Ada Okonkwo',
        email: 'lecturer@sathub.local',
        phone: '+234 800 000 0001',
        department: 'Satcom Engineering',
        cohort: 'Faculty',
        bio: 'Course lead for SatHub pre-live readiness.',
      },
      createdAt: stamped,
      updatedAt: stamped,
    },
    {
      id: 'student_demo',
      username: 'student',
      passwordHash: studentHash,
      role: 'student',
      active: true,
      permissions: permissionsFor('student'),
      profile: {
        fullName: 'Chidi Nwosu',
        email: 'student@sathub.local',
        phone: '+234 800 000 0002',
        department: 'Satcom Engineering',
        cohort: '2026 Cohort A',
        bio: 'Training for live SatHub commissioning.',
      },
      createdAt: stamped,
      updatedAt: stamped,
    },
  ];
}

/**
 * One-time backfill of permissions added to ROLE_PERMISSIONS after a user's
 * account was created. Runs only on ACL schema version bumps — it must NOT run
 * on every loadUsers() or faculty revocations would be silently reverted.
 */
function backfillRolePermissions(users: AppUser[]): AppUser[] {
  return users.map((u) => {
    const defaults = permissionsFor(u.role);
    const missing = defaults.filter((p) => !u.permissions.includes(p));
    if (!missing.length) return u;
    return { ...u, permissions: [...u.permissions, ...missing], updatedAt: now() };
  });
}

async function migrateLegacyUser(u: LegacyUser): Promise<AppUser> {
  const existingHash = u.passwordHash;
  if (existingHash && isPasswordHash(existingHash)) {
    const { password: _p, ...rest } = u;
    return { ...rest, passwordHash: existingHash } as AppUser;
  }
  const plaintext = u.password || '';
  const passwordHash = plaintext ? await hashPassword(plaintext) : await hashPassword(crypto.randomUUID());
  const { password: _p, ...rest } = u;
  return { ...(rest as Omit<LegacyUser, 'password'>), passwordHash } as AppUser;
}

let readyPromise: Promise<void> | null = null;

/** Call once at app boot before relying on auth. */
export function ensureAuthReady(): Promise<void> {
  if (!readyPromise) readyPromise = bootstrapAuth();
  return readyPromise;
}

function finishBootstrap() {
  const schema = Number(storageGet(ACL_SCHEMA_KEY) || '0');
  if (schema < ACL_SCHEMA_VERSION) {
    saveUsers(backfillRolePermissions(loadUsers()));
    storageSet(ACL_SCHEMA_KEY, String(ACL_SCHEMA_VERSION));
  }
}

async function bootstrapAuth() {
  const v2 = storageGet(USERS_KEY);
  if (v2) {
    try {
      const parsed = JSON.parse(v2) as LegacyUser[];
      if (Array.isArray(parsed) && parsed.length) {
        const migrated = await Promise.all(parsed.map(migrateLegacyUser));
        saveUsers(migrated);
        finishBootstrap();
        return;
      }
      if (Array.isArray(parsed)) {
        /* Empty roster — legitimate for seedDemoAccounts=false deployments. */
        finishBootstrap();
        return;
      }
    } catch {
      /* fall through to seed */
    }
  }

  const legacyRaw = storageGet(LEGACY_USERS_KEY);
  if (legacyRaw) {
    try {
      const parsed = JSON.parse(legacyRaw) as LegacyUser[];
      if (Array.isArray(parsed) && parsed.length) {
        const migrated = await Promise.all(parsed.map(migrateLegacyUser));
        saveUsers(migrated);
        storageRemove(LEGACY_USERS_KEY);
        finishBootstrap();
        return;
      }
    } catch {
      /* seed */
    }
  }

  saveUsers(await seedUsers());
  finishBootstrap();
}

export function loadUsers(): AppUser[] {
  const parsed = storageGetJson<LegacyUser[]>(USERS_KEY, []);
  if (!Array.isArray(parsed) || !parsed.length) return [];
  return parsed.map((u) => {
    if (u.passwordHash && isPasswordHash(u.passwordHash)) {
      const { password: _p, ...rest } = u;
      return { ...rest, passwordHash: u.passwordHash } as AppUser;
    }
    /* Sync path: treat missing hash as empty — bootstrap should have fixed this */
    const { password: _p, ...rest } = u;
    return { ...rest, passwordHash: u.passwordHash || '' } as AppUser;
  });
}

export function saveUsers(users: AppUser[]) {
  storageSetJson(USERS_KEY, users);
}

export function getSession(): SessionState | null {
  const session = storageGetJson<SessionState | null>(SESSION_KEY, null);
  if (session?.userId && session.token && session.expiresAt) {
    if (Date.now() > session.expiresAt) {
      setSession(null);
      return null;
    }
    return session;
  }

  /* Legacy sessions predate token binding — force re-login once. */
  const legacy = storageGetJson<{ userId?: string } | null>(LEGACY_SESSION_KEY, null);
  if (legacy?.userId) {
    storageRemove(LEGACY_SESSION_KEY);
    setSession(null);
  }
  return null;
}

export function setSession(session: SessionState | null) {
  if (!session) storageRemove(SESSION_KEY);
  else storageSetJson(SESSION_KEY, session);
}

function bindSessionToUser(userId: string, token: string) {
  const users = loadUsers();
  const idx = users.findIndex((u) => u.id === userId);
  if (idx < 0) return;
  users[idx] = { ...users[idx], sessionTokenHash: sessionDigest(token), updatedAt: now() };
  saveUsers(users);
}

function clearSessionBinding(userId: string) {
  const users = loadUsers();
  const idx = users.findIndex((u) => u.id === userId);
  if (idx < 0 || !users[idx].sessionTokenHash) return;
  users[idx] = { ...users[idx], sessionTokenHash: undefined, updatedAt: now() };
  saveUsers(users);
}

function startSession(userId: string) {
  const token = randomToken(16);
  bindSessionToUser(userId, token);
  setSession({ userId, token, expiresAt: Date.now() + sessionTtlMs() });
}

function touchSession(session: SessionState) {
  setSession({ ...session, expiresAt: Date.now() + sessionTtlMs() });
}

export function findUserByUsername(username: string) {
  return loadUsers().find((u) => u.username.toLowerCase() === username.trim().toLowerCase()) ?? null;
}

export function findUserById(id: string) {
  return loadUsers().find((u) => u.id === id) ?? null;
}

/* —— Login throttling —— */

type LoginGuard = { fails: number; lockedUntil: number };
const MAX_FREE_FAILS = 5;
const BASE_LOCK_MS = 30_000;
const MAX_LOCK_MS = 15 * 60_000;

function readGuards(): Record<string, LoginGuard> {
  return storageGetJson<Record<string, LoginGuard>>(LOGIN_GUARD_KEY, {});
}

function guardFor(username: string): LoginGuard {
  return readGuards()[username.trim().toLowerCase()] ?? { fails: 0, lockedUntil: 0 };
}

function throttleMessage(username: string): string | null {
  const g = guardFor(username);
  if (g.lockedUntil > Date.now()) {
    const secs = Math.ceil((g.lockedUntil - Date.now()) / 1000);
    return `Too many failed attempts — try again in ${secs}s.`;
  }
  return null;
}

function recordFailedLogin(username: string) {
  const key = username.trim().toLowerCase();
  const guards = readGuards();
  const prev = guards[key] ?? { fails: 0, lockedUntil: 0 };
  const fails = prev.fails + 1;
  const lockedUntil =
    fails > MAX_FREE_FAILS
      ? Date.now() + Math.min(BASE_LOCK_MS * 2 ** (fails - MAX_FREE_FAILS - 1), MAX_LOCK_MS)
      : 0;
  guards[key] = { fails, lockedUntil };
  storageSetJson(LOGIN_GUARD_KEY, guards);
}

function clearFailedLogins(username: string) {
  const key = username.trim().toLowerCase();
  const guards = readGuards();
  if (guards[key]) {
    delete guards[key];
    storageSetJson(LOGIN_GUARD_KEY, guards);
  }
}

/* Constant-format dummy hash so unknown usernames still pay PBKDF2 cost —
   removes the fast-path timing oracle. */
const DUMMY_HASH =
  'pbkdf2$210000$00000000000000000000000000000000$0000000000000000000000000000000000000000000000000000000000000000';

const GENERIC_AUTH_ERROR = 'Invalid username or password.';

export async function authenticate(
  username: string,
  password: string,
): Promise<{ ok: true; user: AppUser } | { ok: false; error: string }> {
  await ensureAuthReady();

  const throttled = throttleMessage(username);
  if (throttled) return { ok: false, error: throttled };

  const user = findUserByUsername(username);
  const ok = await verifyPassword(password, user ? user.passwordHash : DUMMY_HASH);
  if (!user || !ok) {
    recordFailedLogin(username);
    return { ok: false, error: GENERIC_AUTH_ERROR };
  }

  clearFailedLogins(username);

  /* Disabled check runs after password verify — no pre-auth existence leak. */
  if (!user.active) return { ok: false, error: 'Account is disabled. Contact faculty.' };

  /* Upgrade legacy plaintext (or empty) hash after successful verify */
  if (!isPasswordHash(user.passwordHash)) {
    const users = loadUsers();
    const idx = users.findIndex((u) => u.id === user.id);
    if (idx >= 0) {
      users[idx] = { ...users[idx], passwordHash: await hashPassword(password), updatedAt: now() };
      saveUsers(users);
    }
  }

  startSession(user.id);
  return { ok: true, user: findUserById(user.id)! };
}

export async function registerStudent(input: {
  username: string;
  password: string;
  fullName: string;
  email: string;
  cohort?: string;
}): Promise<{ ok: true; user: AppUser } | { ok: false; error: string }> {
  await ensureAuthReady();
  if (!APP_CONFIG.allowSelfRegister) {
    return { ok: false, error: 'Self-registration is disabled. Ask faculty to create your account.' };
  }
  const username = input.username.trim().toLowerCase();
  const userErr = validateUsername(username);
  if (userErr) return { ok: false, error: userErr };
  const pwdErr = validatePassword(input.password);
  if (pwdErr) return { ok: false, error: pwdErr };
  if (!input.fullName.trim()) return { ok: false, error: 'Full name is required.' };
  const emailErr = validateEmail(input.email.trim());
  if (emailErr) return { ok: false, error: emailErr };
  if (findUserByUsername(username)) return { ok: false, error: 'Username already exists.' };

  const stamped = now();
  const user: AppUser = {
    id: uid('student'),
    username,
    passwordHash: await hashPassword(input.password),
    role: 'student',
    active: true,
    permissions: permissionsFor('student'),
    profile: {
      fullName: input.fullName.trim().slice(0, 120),
      email: input.email.trim().slice(0, 200),
      phone: '',
      department: 'Satcom Engineering',
      cohort: input.cohort?.trim().slice(0, 80) || 'Unassigned',
      bio: '',
    },
    createdAt: stamped,
    updatedAt: stamped,
  };
  const users = loadUsers();
  users.push(user);
  saveUsers(users);
  startSession(user.id);
  return { ok: true, user };
}

/** First-run bootstrap: create the initial faculty account on an empty roster. */
export async function bootstrapFirstFaculty(input: {
  username: string;
  password: string;
  fullName: string;
  email: string;
  setupCode: string;
}): Promise<{ ok: true; user: AppUser } | { ok: false; error: string }> {
  await ensureAuthReady();
  if (loadUsers().length > 0) {
    return { ok: false, error: 'Accounts are already provisioned on this device.' };
  }
  const expected = APP_CONFIG.facultySetupCode;
  if (!expected || !constantTimeEqual(input.setupCode, expected)) {
    return { ok: false, error: 'Invalid faculty setup code.' };
  }
  const username = input.username.trim().toLowerCase();
  const userErr = validateUsername(username);
  if (userErr) return { ok: false, error: userErr };
  const pwdErr = validatePassword(input.password);
  if (pwdErr) return { ok: false, error: pwdErr };
  if (!input.fullName.trim()) return { ok: false, error: 'Full name is required.' };
  const emailErr = validateEmail(input.email.trim());
  if (emailErr) return { ok: false, error: emailErr };

  const stamped = now();
  const user: AppUser = {
    id: uid('faculty'),
    username,
    passwordHash: await hashPassword(input.password),
    role: 'faculty',
    active: true,
    permissions: permissionsFor('faculty'),
    profile: {
      fullName: input.fullName.trim().slice(0, 120),
      email: input.email.trim().slice(0, 200),
      phone: '',
      department: 'Satcom Engineering',
      cohort: 'Faculty',
      bio: '',
    },
    createdAt: stamped,
    updatedAt: stamped,
  };
  saveUsers([user]);
  startSession(user.id);
  return { ok: true, user };
}

export async function createUserByFaculty(
  actor: Actor,
  input: {
    username: string;
    password: string;
    role: Role;
    fullName: string;
    email: string;
    cohort?: string;
    permissions?: Permission[];
  },
): Promise<{ ok: true; user: AppUser } | { ok: false; error: string }> {
  await ensureAuthReady();
  if (!can(actor.permissions, 'users:manage')) {
    return { ok: false, error: 'ACL denied: users:manage' };
  }
  const username = input.username.trim().toLowerCase();
  const userErr = validateUsername(username);
  if (userErr) return { ok: false, error: userErr };
  const pwdErr = validatePassword(input.password);
  if (pwdErr) return { ok: false, error: pwdErr };
  const emailErr = validateEmail(input.email.trim());
  if (emailErr) return { ok: false, error: emailErr };
  if (findUserByUsername(username)) return { ok: false, error: 'Username already exists.' };

  const stamped = now();
  const user: AppUser = {
    id: uid(input.role),
    username,
    passwordHash: await hashPassword(input.password),
    role: input.role,
    active: true,
    permissions: permissionsFor(input.role, input.permissions),
    profile: {
      fullName: input.fullName.trim().slice(0, 120) || username,
      email: input.email.trim().slice(0, 200),
      phone: '',
      department: 'Satcom Engineering',
      cohort: input.role === 'faculty' ? 'Faculty' : input.cohort?.trim().slice(0, 80) || 'Unassigned',
      bio: '',
    },
    createdAt: stamped,
    updatedAt: stamped,
  };
  const users = loadUsers();
  users.push(user);
  saveUsers(users);
  return { ok: true, user };
}

export function updateUserProfile(userId: string, profile: UserProfile): AppUser | null {
  const users = loadUsers();
  const idx = users.findIndex((u) => u.id === userId);
  if (idx < 0) return null;
  users[idx] = {
    ...users[idx],
    profile: { ...profile },
    updatedAt: now(),
  };
  saveUsers(users);
  return users[idx];
}

export async function updateUserAcl(
  actor: Actor,
  userId: string,
  patch: { active?: boolean; role?: Role; permissions?: Permission[]; password?: string },
): Promise<AppUser | null> {
  if (!can(actor.permissions, 'users:manage')) return null;
  const users = loadUsers();
  const idx = users.findIndex((u) => u.id === userId);
  if (idx < 0) return null;
  const current = users[idx];
  const role = patch.role ?? current.role;
  let passwordHash = current.passwordHash;
  if (patch.password) {
    const pwdErr = validatePassword(patch.password);
    if (pwdErr) return null;
    passwordHash = await hashPassword(patch.password);
  }
  const invalidateSession = Boolean(patch.password) || patch.active === false;
  users[idx] = {
    ...current,
    active: patch.active ?? current.active,
    role,
    permissions: patch.permissions
      ? permissionsFor(role, patch.permissions)
      : patch.role
        ? permissionsFor(role)
        : current.permissions,
    passwordHash,
    /* New password or deactivation kills any live session for this account. */
    sessionTokenHash: invalidateSession ? undefined : current.sessionTokenHash,
    updatedAt: now(),
  };
  saveUsers(users);
  return users[idx];
}

export function logout() {
  const session = getSession();
  if (session) clearSessionBinding(session.userId);
  setSession(null);
}

export function currentUser(): AppUser | null {
  const session = getSession();
  if (!session) return null;
  const user = findUserById(session.userId);
  if (
    !user ||
    !user.active ||
    !user.sessionTokenHash ||
    !constantTimeEqual(user.sessionTokenHash, sessionDigest(session.token))
  ) {
    setSession(null);
    return null;
  }
  /* Sliding expiry on read — token stays bound to the user record. */
  touchSession(session);
  return user;
}

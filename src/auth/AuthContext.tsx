import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { can, type Permission } from './acl';
import {
  authenticate,
  bootstrapFirstFaculty,
  createUserByFaculty,
  currentUser,
  logout as clearSession,
  registerStudent,
  toPublicUser,
  updateUserAcl,
  updateUserProfile,
  loadUsers,
  ensureAuthReady,
  type PublicUser,
  type UserProfile,
} from './store';
import type { Role } from './acl';

type AuthResult = { ok: boolean; error?: string };

type AuthContextValue = {
  ready: boolean;
  user: PublicUser | null;
  users: PublicUser[];
  refreshUsers: () => void;
  login: (username: string, password: string) => Promise<AuthResult>;
  register: (input: {
    username: string;
    password: string;
    fullName: string;
    email: string;
    cohort?: string;
  }) => Promise<AuthResult>;
  bootstrapFaculty: (input: {
    username: string;
    password: string;
    fullName: string;
    email: string;
    setupCode: string;
  }) => Promise<AuthResult>;
  logout: () => void;
  has: (permission: Permission) => boolean;
  saveProfile: (profile: UserProfile) => AuthResult;
  createUser: (input: {
    username: string;
    password: string;
    role: Role;
    fullName: string;
    email: string;
    cohort?: string;
    permissions?: Permission[];
  }) => Promise<AuthResult>;
  patchUser: (
    userId: string,
    patch: { active?: boolean; role?: Role; permissions?: Permission[]; password?: string },
  ) => Promise<AuthResult>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<PublicUser | null>(null);
  const [users, setUsers] = useState<PublicUser[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await ensureAuthReady();
        if (cancelled) return;
        setUsers(loadUsers().map(toPublicUser));
        const current = currentUser();
        setUser(current ? toPublicUser(current) : null);
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const refreshUsers = useCallback(() => {
    setUsers(loadUsers().map(toPublicUser));
    const current = currentUser();
    setUser(current ? toPublicUser(current) : null);
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    const result = await authenticate(username, password);
    if (!result.ok) return { ok: false, error: result.error };
    setUser(toPublicUser(result.user));
    setUsers(loadUsers().map(toPublicUser));
    return { ok: true };
  }, []);

  const register = useCallback(
    async (input: {
      username: string;
      password: string;
      fullName: string;
      email: string;
      cohort?: string;
    }) => {
      const result = await registerStudent(input);
      if (!result.ok) return { ok: false, error: result.error };
      setUser(toPublicUser(result.user));
      setUsers(loadUsers().map(toPublicUser));
      return { ok: true };
    },
    [],
  );

  const bootstrapFaculty = useCallback(
    async (input: {
      username: string;
      password: string;
      fullName: string;
      email: string;
      setupCode: string;
    }) => {
      const result = await bootstrapFirstFaculty(input);
      if (!result.ok) return { ok: false, error: result.error };
      setUser(toPublicUser(result.user));
      setUsers(loadUsers().map(toPublicUser));
      return { ok: true };
    },
    [],
  );

  const logout = useCallback(() => {
    clearSession();
    setUser(null);
  }, []);

  const has = useCallback(
    (permission: Permission) => {
      if (!user) return false;
      return can(user.permissions, permission);
    },
    [user],
  );

  const saveProfile = useCallback(
    (profile: UserProfile) => {
      if (!user) return { ok: false, error: 'Not signed in.' };
      if (!can(user.permissions, 'profile:edit')) return { ok: false, error: 'ACL denied: profile:edit' };
      const updated = updateUserProfile(user.id, profile);
      if (!updated) return { ok: false, error: 'Could not save profile.' };
      setUser(toPublicUser(updated));
      setUsers(loadUsers().map(toPublicUser));
      return { ok: true };
    },
    [user],
  );

  const createUser = useCallback(
    async (input: {
      username: string;
      password: string;
      role: Role;
      fullName: string;
      email: string;
      cohort?: string;
      permissions?: Permission[];
    }) => {
      if (!user) return { ok: false, error: 'Not signed in.' };
      const result = await createUserByFaculty(user, input);
      if (!result.ok) return { ok: false, error: result.error };
      setUsers(loadUsers().map(toPublicUser));
      return { ok: true };
    },
    [user],
  );

  const patchUser = useCallback(
    async (
      userId: string,
      patch: { active?: boolean; role?: Role; permissions?: Permission[]; password?: string },
    ) => {
      if (!user) return { ok: false, error: 'Not signed in.' };
      const updated = await updateUserAcl(user, userId, patch);
      if (!updated) return { ok: false, error: 'User not found or password too short.' };
      setUsers(loadUsers().map(toPublicUser));
      if (user.id === userId) setUser(toPublicUser(updated));
      return { ok: true };
    },
    [user],
  );

  const value = useMemo(
    () => ({
      ready,
      user,
      users,
      refreshUsers,
      login,
      register,
      bootstrapFaculty,
      logout,
      has,
      saveProfile,
      createUser,
      patchUser,
    }),
    [
      ready,
      user,
      users,
      refreshUsers,
      login,
      register,
      bootstrapFaculty,
      logout,
      has,
      saveProfile,
      createUser,
      patchUser,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

export type Role = 'student' | 'faculty';

export type Permission =
  | 'sandbox:enter'
  | 'labs:enter'
  | 'labs:assess'
  | 'profile:edit'
  | 'users:view'
  | 'users:manage'
  | 'progress:view_own'
  | 'progress:view_all'
  | 'progress:reset'
  | 'trainer:enter'
  | 'classroom:view'
  | 'classroom:submit'
  | 'classroom:manage'
  | 'classroom:grade'
  | 'lms:view'
  | 'lms:post'
  | 'lms:manage';

/** Minimum identity shape stores need for ACL checks and authorship. */
export type Actor = {
  id: string;
  role: Role;
  permissions: Permission[];
  username?: string;
  profile?: { fullName?: string };
};

export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  student: [
    'sandbox:enter',
    'labs:enter',
    'labs:assess',
    'profile:edit',
    'progress:view_own',
    'trainer:enter',
    'classroom:view',
    'classroom:submit',
    'lms:view',
    'lms:post',
  ],
  faculty: [
    'sandbox:enter',
    'labs:enter',
    'labs:assess',
    'profile:edit',
    'users:view',
    'users:manage',
    'progress:view_own',
    'progress:view_all',
    'progress:reset',
    'trainer:enter',
    'classroom:view',
    'classroom:manage',
    'classroom:grade',
    'lms:view',
    'lms:post',
    'lms:manage',
  ],
};

export function permissionsFor(role: Role, overrides?: Permission[]): Permission[] {
  /* Explicit override (including an empty list) wins — otherwise role defaults. */
  if (overrides !== undefined) return [...new Set(overrides)];
  return [...ROLE_PERMISSIONS[role]];
}

export function can(perms: Permission[], permission: Permission): boolean {
  return perms.includes(permission);
}

/** Throw when the actor lacks a permission — enforcement inside data stores. */
export function requirePerm(actor: Actor | null | undefined, permission: Permission): void {
  if (!actor || !can(actor.permissions, permission)) {
    throw new Error(`ACL denied: ${permission}`);
  }
}

/** Display name derived from the actor — never trust caller-supplied names. */
export function actorName(actor: Actor): string {
  return actor.profile?.fullName?.trim() || actor.username || actor.id;
}

export const PERMISSION_LABELS: Record<Permission, string> = {
  'sandbox:enter': 'Enter Sandbox',
  'labs:enter': 'Enter Guided labs',
  'labs:assess': 'Mark labs passed',
  'profile:edit': 'Edit own profile',
  'users:view': 'View user roster',
  'users:manage': 'Create and manage users / ACL',
  'progress:view_own': 'View own lab progress',
  'progress:view_all': 'View all students’ progress',
  'progress:reset': 'Reset student progress',
  'trainer:enter': 'Open SatHub trainer',
  'classroom:view': 'View classroom assignments & quizzes',
  'classroom:submit': 'Submit assignments and take quizzes',
  'classroom:manage': 'Create and publish classroom work',
  'classroom:grade': 'Grade assignment submissions',
  'lms:view': 'View library, discussions, and lectures',
  'lms:post': 'Post in group discussions and live chat',
  'lms:manage': 'Publish library items, lectures, and go live',
};

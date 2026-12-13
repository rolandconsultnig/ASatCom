import { requirePerm, type Actor } from '../auth/acl';
import { storageGetJson, storageRemove, storageSetJson } from '../lib/safeStorage';
import type { AppMode, HubRecord, Platform, SessionPrefs } from '../types';

const RECORDS_KEY = 'sathub-trainer-v1';
const PREFS_KEY = 'sathub-trainer-prefs-v1';
const LAB_PROGRESS_KEY = 'sathub-trainer-labs-v1';

function labProgressKey(userId?: string | null) {
  return userId ? `${LAB_PROGRESS_KEY}:${userId}` : LAB_PROGRESS_KEY;
}

export function loadRecords(): HubRecord[] {
  const parsed = storageGetJson<HubRecord[]>(RECORDS_KEY, []);
  return Array.isArray(parsed) ? parsed : [];
}

export function saveRecord(kind: string, payload: unknown): HubRecord {
  const record: HubRecord = {
    kind,
    payload,
    savedAt: new Date().toISOString(),
  };
  const all = loadRecords();
  all.push(record);
  storageSetJson(RECORDS_KEY, all.slice(-200));
  return record;
}

const FALLBACK_PREFS: SessionPrefs = { platform: 'Evolution', mode: null, entered: false };

export function defaultPlatform(): Platform {
  const parsed = storageGetJson<SessionPrefs | null>(PREFS_KEY, null);
  return parsed?.platform || FALLBACK_PREFS.platform;
}

export function defaultMode(): AppMode | null {
  const parsed = storageGetJson<SessionPrefs | null>(PREFS_KEY, null);
  return parsed?.mode ?? FALLBACK_PREFS.mode;
}

export function loadPrefs(): SessionPrefs {
  const parsed = storageGetJson<SessionPrefs | null>(PREFS_KEY, null);
  if (!parsed) return { ...FALLBACK_PREFS };
  return {
    platform: parsed.platform || defaultPlatform(),
    mode: parsed.mode ?? defaultMode(),
    entered: Boolean(parsed.entered),
  };
}

export function savePrefs(prefs: SessionPrefs) {
  storageSetJson(PREFS_KEY, prefs);
}

export type LabProgressMap = Record<string, { passed: boolean; completedAt?: string }>;

export function loadLabProgress(userId?: string | null): LabProgressMap {
  return storageGetJson<LabProgressMap>(labProgressKey(userId), {});
}

export function saveLabProgress(map: LabProgressMap, userId?: string | null) {
  storageSetJson(labProgressKey(userId), map);
}

export function markLabPassed(labId: string, actor: Actor) {
  /* Progress writes are bound to the actor — cannot mark others passed. */
  requirePerm(actor, 'labs:assess');
  const map = loadLabProgress(actor.id);
  map[labId] = { passed: true, completedAt: new Date().toISOString() };
  saveLabProgress(map, actor.id);
  return map;
}

export function clearLabProgress(actor: Actor, userId: string) {
  requirePerm(actor, 'progress:reset');
  storageRemove(labProgressKey(userId));
}

export function loadAllStudentProgress(
  actor: Actor,
  userIds: string[],
): Record<string, LabProgressMap> {
  requirePerm(actor, 'progress:view_all');
  const out: Record<string, LabProgressMap> = {};
  userIds.forEach((id) => {
    out[id] = loadLabProgress(id);
  });
  return out;
}

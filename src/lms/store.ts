import { can, requirePerm, actorName, type Actor } from '../auth/acl';
import { randomToken } from '../lib/digest';
import { storageGet, storageGetJson, storageSetJson } from '../lib/safeStorage';
import { FORUM_CHANNELS } from './enterprise';
import type {
  DiscussionReply,
  DiscussionThread,
  LibraryCategory,
  LibraryResource,
  LiveChatMessage,
  LivePresence,
  LiveSession,
  VideoLecture,
} from './types';

const LIBRARY_KEY = 'sathub-lms-library-v1';
const THREADS_KEY = 'sathub-lms-threads-v1';
const REPLIES_KEY = 'sathub-lms-replies-v1';
const LECTURES_KEY = 'sathub-lms-lectures-v1';
const LIVE_KEY = 'sathub-lms-live-v1';
const LIVE_CHAT_KEY = 'sathub-lms-live-chat-v1';
const LIVE_PRESENCE_KEY = 'sathub-lms-live-presence-v1';
const BOOKMARKS_KEY = 'sathub-lms-bookmarks-v1';
const READ_PROGRESS_KEY = 'sathub-lms-read-progress-v1';
const LECTURE_PROGRESS_KEY = 'sathub-lms-lecture-progress-v1';

function now() {
  return new Date().toISOString();
}

function uid(prefix: string) {
  return `${prefix}_${randomToken(6)}`;
}

const MAX_POST_CHARS = 8_000;
const MAX_BODY_CHARS = 20_000;
const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{6,20}$/;

function sanitizeYoutubeId(raw: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  return YOUTUBE_ID_RE.test(trimmed) ? trimmed : null;
}

function sanitizeChannel(channel: string): string {
  return FORUM_CHANNELS.some((c) => c.id === channel) ? channel : 'general';
}

function readJson<T>(key: string, fallback: T): T {
  return storageGetJson(key, fallback);
}

function writeJson(key: string, value: unknown) {
  storageSetJson(key, value);
}

export const LIBRARY_CATEGORY_LABEL: Record<LibraryCategory, string> = {
  fundamentals: 'Fundamentals',
  'rf-chain': 'RF chain',
  commissioning: 'Commissioning',
  'noc-ops': 'NOC operations',
  platforms: 'Platforms',
  'field-safety': 'Field safety',
};

function seedLibrary(): LibraryResource[] {
  const stamped = now();
  return [
    {
      id: 'lib_look_angles',
      title: 'Look angles: True Az, Mag Az, and Elevation',
      summary: 'How field engineers convert satellite look angles into compass and inclinometer settings.',
      category: 'fundamentals',
      tags: ['azimuth', 'elevation', 'declination'],
      readingMin: 8,
      author: 'SatHub Faculty',
      publishedAt: stamped,
      status: 'published',
      body: `True azimuth is measured clockwise from geographic North. Magnetic azimuth is what a handheld compass shows after magnetic declination is applied (Mag = True − Declination East).\n\nElevation is the angle above the local horizon (0°) toward zenith (90°). Before you peak, confirm line-of-sight: any obstacle taller than the required elevation along the boresight will prevent lock even with perfect Az.\n\nIn the pointing workbench, practice switching True N / Mag N and reading the job-card export used in live installs.`,
    },
    {
      id: 'lib_peak_pole',
      title: 'Peak & pole field procedure',
      summary: 'Coarse lock → fine Az/El peaking → polarization for cross-pol isolation.',
      category: 'commissioning',
      tags: ['peak', 'pole', 'cross-pol'],
      readingMin: 10,
      author: 'SatHub Faculty',
      publishedAt: stamped,
      status: 'published',
      body: `1. Coarse point to the required look angles and acquire the forward carrier.\n2. Peak: loosen clamps slightly; nudge Az for maximum Es/No, then El, then repeat.\n3. Torque clamps without moving the boresight.\n4. Pole: rotate feed/OMT for max co-pol while NOC watches cross-pol null.\n5. Record as-built Az/El/Pol on the job card and close the Tx authorize window when done.\n\nPass criteria in this trainer mirror typical classroom gates for peak quality and isolation.`,
    },
    {
      id: 'lib_buc_lnb',
      title: 'BUC, LNB, and IF frequencies',
      summary: 'Outdoor RF chain choices for C-band and Ku-band virtual VSAT kits.',
      category: 'rf-chain',
      tags: ['BUC', 'LNB', 'IF'],
      readingMin: 7,
      author: 'SatHub Faculty',
      publishedAt: stamped,
      status: 'published',
      body: `The BUC upconverts the modem’s L-band Tx to the uplink band. The LNB downconverts the downlink to an IF the modem can demodulate: IF ≈ |Rx − LO|.\n\nMatch band, LO, and polarization to the work order. Wrong LO or pol can look like a pointing failure. Always verify 10 MHz reference and DC to the BUC before blaming the sky.`,
    },
    {
      id: 'lib_rain_acm',
      title: 'Rain fade and ACM / FlexACM',
      summary: 'Why ModCod steps down in rain and how NOC interprets alarms.',
      category: 'noc-ops',
      tags: ['rain', 'ACM', 'alarms'],
      readingMin: 6,
      author: 'SatHub Faculty',
      publishedAt: stamped,
      status: 'published',
      body: `Rain increases path attenuation. Adaptive coding and modulation (ACM / FlexACM) steps ModCod down to protect the link at the cost of throughput.\n\nIn labs, raise rain fade and watch C/N, ModCod, and alarms. Field tip: do not re-peak aggressively during a storm unless NOC confirms the drop is pointing-related.`,
    },
    {
      id: 'lib_platforms',
      title: 'Evolution, Velocity, and Dialog at a glance',
      summary: 'How the three SatHub platform skins map to real NMS workflows.',
      category: 'platforms',
      tags: ['Evolution', 'Velocity', 'Dialog'],
      readingMin: 5,
      author: 'SatHub Faculty',
      publishedAt: stamped,
      status: 'published',
      body: `Evolution emphasizes classic iBuilder / iMonitor / iSite flows. Velocity leans into Pulse-style dashboards. Dialog highlights MDM FlexACM commissioning language.\n\nYour classroom labs use the same underlying trainer; switch platforms to learn naming differences you will hear from multi-vendor NOCs.`,
    },
    {
      id: 'lib_safety',
      title: 'Field safety & earthing checklist',
      summary: 'PPE, bonding, and coax isolation before you energize RF.',
      category: 'field-safety',
      tags: ['PPE', 'grounding', 'safety'],
      readingMin: 5,
      author: 'SatHub Faculty',
      publishedAt: stamped,
      status: 'published',
      body: `Wear PPE appropriate to mast height. Bond the mount to site earth. Confirm isolation before connecting outdoor coax. Keep a spotter for ladder work.\n\nThe pointing workbench pre-flight checklist mirrors what supervisors expect on day-one installs.`,
    },
  ];
}

function seedThreads(): DiscussionThread[] {
  const stamped = now();
  return [
    {
      id: 'thr_welcome',
      title: 'SOP: How to post a field blocker',
      body: 'Required format: (1) Site / remote name (2) Satellite (3) True Az / El / Pol shown on job card (4) Field meter score (5) Exact error. Faculty will resolve threads once verified.',
      authorId: 'faculty_demo',
      authorName: 'Dr. Ada Okonkwo',
      authorRole: 'faculty',
      tags: ['sop', 'process'],
      channel: 'general',
      pinned: true,
      resolved: false,
      createdAt: stamped,
      updatedAt: stamped,
    },
    {
      id: 'thr_az_el',
      title: 'Mag vs True Az — compass mismatch on Abuja pad',
      body: 'I locked faster once I switched the workbench to Mag N to match my compass. Declination readout was about −1.2° E. Confirming process with cohort.',
      authorId: 'student_demo',
      authorName: 'Chidi Nwosu',
      authorRole: 'student',
      tags: ['pointing', 'compass'],
      channel: 'pointing',
      pinned: false,
      resolved: true,
      createdAt: stamped,
      updatedAt: stamped,
    },
  ];
}

function seedReplies(): DiscussionReply[] {
  const stamped = now();
  return [
    {
      id: 'rep_1',
      threadId: 'thr_az_el',
      body: 'Abuja demo site declination is roughly −1.2° E in the trainer model. Mag Az will sit a bit west of True Az.',
      authorId: 'faculty_demo',
      authorName: 'Dr. Ada Okonkwo',
      authorRole: 'faculty',
      createdAt: stamped,
    },
  ];
}

function seedLectures(): VideoLecture[] {
  const stamped = now();
  return [
    {
      id: 'lec_vsat_intro',
      title: 'Introduction to VSAT & GEO links',
      description: 'Orbit geometry, look angles, and what a field tech actually peaking on a pad.',
      durationMin: 18,
      level: 'intro',
      youtubeId: null,
      transcript:
        'Welcome. Today we cover why GEO satellites appear fixed, how Az/El mounts work, and why peaking is a two-axis search around the predicted look angle. Watch for the difference between true north and magnetic north before you set clamps.',
      chapters: [
        { id: 'c1', title: 'GEO geometry', startSec: 0, summary: 'Why the bird looks fixed in the sky.' },
        { id: 'c2', title: 'Look angles', startSec: 240, summary: 'Az from North, El from horizon.' },
        { id: 'c3', title: 'Field peaking', startSec: 540, summary: 'Coarse then fine meter maximization.' },
      ],
      tags: ['VSAT', 'GEO', 'intro'],
      publishedAt: stamped,
      status: 'published',
      createdBy: 'faculty_demo',
    },
    {
      id: 'lec_commission',
      title: 'iSite commissioning walkthrough',
      description: 'Terminal → modem → BUC/LNB → lock → hub RF → peak & pole → commission.',
      durationMin: 24,
      level: 'intermediate',
      youtubeId: null,
      transcript:
        'Commissioning is a gated workflow. Do not skip peak and pole. Coordinate Tx authorize with NOC. Export the job card after as-built readings are recorded.',
      chapters: [
        { id: 'c1', title: 'Virtual VSAT kit', startSec: 0, summary: 'Dish × band selection.' },
        { id: 'c2', title: 'RF chain', startSec: 300, summary: 'BUC power and LNB LO.' },
        { id: 'c3', title: 'Lock & peak', startSec: 720, summary: 'Workbench acquire then fine peak.' },
      ],
      tags: ['iSite', 'commissioning'],
      publishedAt: stamped,
      status: 'published',
      createdBy: 'faculty_demo',
    },
    {
      id: 'lec_rain_noc',
      title: 'NOC view: rain fade & alarms',
      description: 'Reading C/N, ModCod, and alarm drill-down during fade events.',
      durationMin: 16,
      level: 'field',
      youtubeId: null,
      transcript:
        'When rain increases, expect ACM to step down. Distinguish weather from a remote fault by correlating multiple remotes and spectrum. Use the Pulse / iMonitor views in the trainer to rehearse triage language for live NOC shifts.',
      chapters: [
        { id: 'c1', title: 'Fade signature', startSec: 0, summary: 'C/N drop across sites.' },
        { id: 'c2', title: 'Alarm triage', startSec: 360, summary: 'Critical vs major vs noise.' },
      ],
      tags: ['NOC', 'rain', 'alarms'],
      publishedAt: stamped,
      status: 'published',
      createdBy: 'faculty_demo',
    },
  ];
}

function seedLive(): LiveSession[] {
  const start = new Date();
  start.setHours(start.getHours() + 2);
  const stamped = now();
  return [
    {
      id: 'live_office_hours',
      title: 'Weekly office hours · Pointing & peak/pole',
      agenda: 'Q&A on look angles, Mag/True Az, LOS clearance, and job-card exports. Bring your lab screenshots.',
      hostId: 'faculty_demo',
      hostName: 'Dr. Ada Okonkwo',
      startsAt: start.toISOString(),
      status: 'scheduled',
      createdAt: stamped,
      endedAt: null,
    },
  ];
}

function migrateThreads(threads: DiscussionThread[]): DiscussionThread[] {
  return threads.map((t) => ({
    ...t,
    channel: t.channel || 'general',
    resolved: Boolean(t.resolved),
  }));
}

function ensureSeeded() {
  if (!storageGet(LIBRARY_KEY)) writeJson(LIBRARY_KEY, seedLibrary());
  if (!storageGet(THREADS_KEY)) writeJson(THREADS_KEY, seedThreads());
  else {
    const threads = readJson<DiscussionThread[]>(THREADS_KEY, []);
    if (threads.some((t) => !t.channel)) writeJson(THREADS_KEY, migrateThreads(threads));
  }
  if (!storageGet(REPLIES_KEY)) writeJson(REPLIES_KEY, seedReplies());
  if (!storageGet(LECTURES_KEY)) writeJson(LECTURES_KEY, seedLectures());
  if (!storageGet(LIVE_KEY)) writeJson(LIVE_KEY, seedLive());
  if (!storageGet(LIVE_CHAT_KEY)) writeJson(LIVE_CHAT_KEY, [] as LiveChatMessage[]);
  if (!storageGet(LIVE_PRESENCE_KEY)) writeJson(LIVE_PRESENCE_KEY, [] as LivePresence[]);
  if (!storageGet(BOOKMARKS_KEY)) writeJson(BOOKMARKS_KEY, {} as Record<string, string[]>);
  if (!storageGet(READ_PROGRESS_KEY)) writeJson(READ_PROGRESS_KEY, {} as Record<string, string[]>);
  if (!storageGet(LECTURE_PROGRESS_KEY)) writeJson(LECTURE_PROGRESS_KEY, {} as Record<string, string[]>);
}

ensureSeeded();

/* —— Library —— */
export function listLibrary(actor: Actor | null = null): LibraryResource[] {
  ensureSeeded();
  const includeDraft = !!actor && can(actor.permissions, 'lms:manage');
  const all = readJson<LibraryResource[]>(LIBRARY_KEY, []);
  return all
    .filter((r) => includeDraft || r.status === 'published')
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}

export function getLibraryItem(actor: Actor | null, id: string): LibraryResource | null {
  return listLibrary(actor).find((r) => r.id === id) ?? null;
}

export function publishLibraryItem(
  actor: Actor,
  input: {
    title: string;
    summary: string;
    category: LibraryCategory;
    tags: string[];
    body: string;
    readingMin: number;
  },
): LibraryResource {
  requirePerm(actor, 'lms:manage');
  const item: LibraryResource = {
    id: uid('lib'),
    title: input.title.slice(0, 200),
    summary: input.summary.slice(0, 500),
    category: input.category,
    tags: input.tags.slice(0, 20),
    body: input.body.slice(0, MAX_BODY_CHARS),
    readingMin: Math.max(1, Math.min(600, input.readingMin)),
    author: actorName(actor),
    publishedAt: now(),
    status: 'published',
  };
  const all = readJson<LibraryResource[]>(LIBRARY_KEY, []);
  writeJson(LIBRARY_KEY, [item, ...all]);
  return item;
}

/* —— Discussion —— */
export function listThreads(): DiscussionThread[] {
  ensureSeeded();
  return readJson<DiscussionThread[]>(THREADS_KEY, []).sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}

export function listReplies(threadId: string): DiscussionReply[] {
  ensureSeeded();
  return readJson<DiscussionReply[]>(REPLIES_KEY, [])
    .filter((r) => r.threadId === threadId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export function createThread(
  actor: Actor,
  input: {
    title: string;
    body: string;
    tags: string[];
    channel: string;
  },
): DiscussionThread {
  requirePerm(actor, 'lms:post');
  const stamped = now();
  const thread: DiscussionThread = {
    id: uid('thr'),
    title: input.title.trim().slice(0, 200),
    body: input.body.trim().slice(0, MAX_POST_CHARS),
    /* Authorship is bound to the signed-in actor — cannot be forged. */
    authorId: actor.id,
    authorName: actorName(actor),
    authorRole: actor.role,
    tags: input.tags.slice(0, 20),
    channel: sanitizeChannel(input.channel),
    pinned: false,
    resolved: false,
    createdAt: stamped,
    updatedAt: stamped,
  };
  writeJson(THREADS_KEY, [thread, ...readJson<DiscussionThread[]>(THREADS_KEY, [])]);
  return thread;
}

export function replyToThread(
  actor: Actor,
  input: {
    threadId: string;
    body: string;
  },
): DiscussionReply {
  requirePerm(actor, 'lms:post');
  const threads = readJson<DiscussionThread[]>(THREADS_KEY, []);
  if (!threads.some((t) => t.id === input.threadId)) throw new Error('Thread not found');
  const reply: DiscussionReply = {
    id: uid('rep'),
    threadId: input.threadId,
    body: input.body.trim().slice(0, MAX_POST_CHARS),
    authorId: actor.id,
    authorName: actorName(actor),
    authorRole: actor.role,
    createdAt: now(),
  };
  writeJson(REPLIES_KEY, [...readJson<DiscussionReply[]>(REPLIES_KEY, []), reply]);
  writeJson(
    THREADS_KEY,
    threads.map((t) => (t.id === input.threadId ? { ...t, updatedAt: now() } : t)),
  );
  return reply;
}

export function togglePinThread(actor: Actor, threadId: string): void {
  requirePerm(actor, 'lms:manage');
  const threads = readJson<DiscussionThread[]>(THREADS_KEY, []).map((t) =>
    t.id === threadId ? { ...t, pinned: !t.pinned, updatedAt: now() } : t,
  );
  writeJson(THREADS_KEY, threads);
}

export function toggleResolveThread(actor: Actor, threadId: string): void {
  requirePerm(actor, 'lms:manage');
  const threads = readJson<DiscussionThread[]>(THREADS_KEY, []).map((t) =>
    t.id === threadId ? { ...t, resolved: !t.resolved, updatedAt: now() } : t,
  );
  writeJson(THREADS_KEY, threads);
}

/* —— Personal learning progress —— */
export function getBookmarks(actor: Actor): string[] {
  ensureSeeded();
  return readJson<Record<string, string[]>>(BOOKMARKS_KEY, {})[actor.id] ?? [];
}

export function toggleBookmark(actor: Actor, resourceId: string): string[] {
  const all = readJson<Record<string, string[]>>(BOOKMARKS_KEY, {});
  const cur = new Set(all[actor.id] ?? []);
  if (cur.has(resourceId)) cur.delete(resourceId);
  else cur.add(resourceId);
  const next = [...cur];
  all[actor.id] = next;
  writeJson(BOOKMARKS_KEY, all);
  return next;
}

export function getReadResources(actor: Actor): string[] {
  ensureSeeded();
  return readJson<Record<string, string[]>>(READ_PROGRESS_KEY, {})[actor.id] ?? [];
}

export function markResourceRead(actor: Actor, resourceId: string): string[] {
  const all = readJson<Record<string, string[]>>(READ_PROGRESS_KEY, {});
  const cur = new Set(all[actor.id] ?? []);
  cur.add(resourceId);
  const next = [...cur];
  all[actor.id] = next;
  writeJson(READ_PROGRESS_KEY, all);
  return next;
}

export function getCompletedLectures(actor: Actor): string[] {
  ensureSeeded();
  return readJson<Record<string, string[]>>(LECTURE_PROGRESS_KEY, {})[actor.id] ?? [];
}

export function markLectureComplete(actor: Actor, lectureId: string): string[] {
  const all = readJson<Record<string, string[]>>(LECTURE_PROGRESS_KEY, {});
  const cur = new Set(all[actor.id] ?? []);
  cur.add(lectureId);
  const next = [...cur];
  all[actor.id] = next;
  writeJson(LECTURE_PROGRESS_KEY, all);
  return next;
}

export type LmsOpsSnapshot = {
  libraryPublished: number;
  threadsOpen: number;
  threadsResolved: number;
  lecturesPublished: number;
  liveNow: number;
  liveScheduled: number;
  bookmarks: number;
  articlesRead: number;
  lecturesDone: number;
};

export function getLmsOpsSnapshot(actor: Actor): LmsOpsSnapshot {
  ensureSeeded();
  const threads = listThreads();
  const live = listLiveSessions();
  return {
    libraryPublished: listLibrary().length,
    threadsOpen: threads.filter((t) => !t.resolved).length,
    threadsResolved: threads.filter((t) => t.resolved).length,
    lecturesPublished: listLectures().length,
    liveNow: live.filter((s) => s.status === 'live').length,
    liveScheduled: live.filter((s) => s.status === 'scheduled').length,
    bookmarks: getBookmarks(actor).length,
    articlesRead: getReadResources(actor).length,
    lecturesDone: getCompletedLectures(actor).length,
  };
}

/* —— Video lectures —— */
export function listLectures(actor: Actor | null = null): VideoLecture[] {
  ensureSeeded();
  const includeDraft = !!actor && can(actor.permissions, 'lms:manage');
  return readJson<VideoLecture[]>(LECTURES_KEY, [])
    .filter((l) => includeDraft || l.status === 'published')
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}

export function publishLecture(
  actor: Actor,
  input: {
    title: string;
    description: string;
    durationMin: number;
    level: VideoLecture['level'];
    youtubeId: string | null;
    transcript: string;
    tags: string[];
  },
): VideoLecture {
  requirePerm(actor, 'lms:manage');
  const lecture: VideoLecture = {
    id: uid('lec'),
    title: input.title.trim().slice(0, 200),
    description: input.description.trim().slice(0, 2000),
    durationMin: Math.max(1, Math.min(600, input.durationMin)),
    level: input.level,
    youtubeId: sanitizeYoutubeId(input.youtubeId),
    transcript: input.transcript.trim().slice(0, MAX_BODY_CHARS),
    chapters: [
      { id: uid('ch'), title: 'Introduction', startSec: 0, summary: input.description.slice(0, 80) },
    ],
    tags: input.tags.slice(0, 20),
    publishedAt: now(),
    status: 'published',
    createdBy: actor.id,
  };
  writeJson(LECTURES_KEY, [lecture, ...readJson<VideoLecture[]>(LECTURES_KEY, [])]);
  return lecture;
}

/* —— Live sessions —— */
export function listLiveSessions(): LiveSession[] {
  ensureSeeded();
  return readJson<LiveSession[]>(LIVE_KEY, []).sort((a, b) => {
    const order = { live: 0, scheduled: 1, ended: 2 };
    if (order[a.status] !== order[b.status]) return order[a.status] - order[b.status];
    return a.startsAt.localeCompare(b.startsAt);
  });
}

export function createLiveSession(
  actor: Actor,
  input: {
    title: string;
    agenda: string;
    startsAt: string;
  },
): LiveSession {
  requirePerm(actor, 'lms:manage');
  const session: LiveSession = {
    id: uid('live'),
    title: input.title.trim().slice(0, 200),
    agenda: input.agenda.trim().slice(0, 2000),
    hostId: actor.id,
    hostName: actorName(actor),
    startsAt: input.startsAt,
    status: 'scheduled',
    createdAt: now(),
    endedAt: null,
  };
  writeJson(LIVE_KEY, [session, ...readJson<LiveSession[]>(LIVE_KEY, [])]);
  return session;
}

export function setLiveStatus(
  actor: Actor,
  sessionId: string,
  status: LiveSession['status'],
): LiveSession | null {
  requirePerm(actor, 'lms:manage');
  let found: LiveSession | null = null;
  const next = readJson<LiveSession[]>(LIVE_KEY, []).map((s) => {
    if (s.id !== sessionId) {
      /* Only one live room at a time for classroom clarity */
      if (status === 'live' && s.status === 'live') {
        return { ...s, status: 'ended' as const, endedAt: now() };
      }
      return s;
    }
    found = {
      ...s,
      status,
      endedAt: status === 'ended' ? now() : null,
    };
    return found;
  });
  writeJson(LIVE_KEY, next);
  return found;
}

export function listLiveChat(sessionId: string): LiveChatMessage[] {
  return readJson<LiveChatMessage[]>(LIVE_CHAT_KEY, [])
    .filter((m) => m.sessionId === sessionId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export function postLiveChat(
  actor: Actor,
  input: {
    sessionId: string;
    body: string;
    raisedHand?: boolean;
  },
): LiveChatMessage {
  requirePerm(actor, 'lms:post');
  const session = readJson<LiveSession[]>(LIVE_KEY, []).find((s) => s.id === input.sessionId);
  if (!session) throw new Error('Live session not found');
  if (session.status !== 'live') throw new Error('Chat opens when the session goes live.');
  const msg: LiveChatMessage = {
    id: uid('lmsg'),
    sessionId: input.sessionId,
    authorId: actor.id,
    authorName: actorName(actor),
    authorRole: actor.role,
    body: input.body.trim().slice(0, 2000),
    raisedHand: input.raisedHand,
    createdAt: now(),
  };
  writeJson(LIVE_CHAT_KEY, [...readJson<LiveChatMessage[]>(LIVE_CHAT_KEY, []), msg]);
  return msg;
}

export function heartbeatPresence(actor: Actor, sessionId: string): LivePresence[] {
  const cutoff = Date.now() - 45_000;
  const others = readJson<LivePresence[]>(LIVE_PRESENCE_KEY, []).filter(
    (p) => p.lastSeen >= cutoff && !(p.sessionId === sessionId && p.userId === actor.id),
  );
  const mine: LivePresence = {
    sessionId,
    userId: actor.id,
    displayName: actorName(actor),
    role: actor.role,
    lastSeen: Date.now(),
  };
  const all = [...others, mine];
  writeJson(LIVE_PRESENCE_KEY, all);
  return all.filter((p) => p.sessionId === sessionId);
}

export function listPresence(sessionId: string): LivePresence[] {
  const cutoff = Date.now() - 45_000;
  return readJson<LivePresence[]>(LIVE_PRESENCE_KEY, []).filter(
    (p) => p.sessionId === sessionId && p.lastSeen >= cutoff,
  );
}

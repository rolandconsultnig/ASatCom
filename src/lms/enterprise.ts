/** Enterprise LMS module catalog — stable codes used in UI chrome & audits. */

export type PortalModuleId =
  | 'home'
  | 'library'
  | 'discussion'
  | 'lectures'
  | 'classroom'
  | 'trainer'
  | 'roster'
  | 'profile';

export type PortalModule = {
  id: PortalModuleId;
  code: string;
  label: string;
  short: string;
  blurb: string;
  audience: 'both' | 'student' | 'faculty';
};

export const PORTAL_MODULES: PortalModule[] = [
  {
    id: 'home',
    code: 'OPS-00',
    label: 'Learning Operations',
    short: 'Operations',
    blurb: 'Cohort readiness, due work, live sessions, and lab gate status.',
    audience: 'both',
  },
  {
    id: 'library',
    code: 'KB-01',
    label: 'Knowledge Base',
    short: 'Knowledge Base',
    blurb: 'Controlled technical articles with reading progress and bookmarks.',
    audience: 'both',
  },
  {
    id: 'discussion',
    code: 'FRM-02',
    label: 'Cohort Forum',
    short: 'Forum',
    blurb: 'Channelized technical Q&A with pin, resolve, and faculty moderation.',
    audience: 'both',
  },
  {
    id: 'lectures',
    code: 'LS-03',
    label: 'Learning Studio',
    short: 'Studio',
    blurb: 'On-demand lecture packages and supervised live classroom sessions.',
    audience: 'both',
  },
  {
    id: 'classroom',
    code: 'ASM-04',
    label: 'Assessments',
    short: 'Assessments',
    blurb: 'Graded work orders, timed quizzes, and faculty markbook.',
    audience: 'both',
  },
  {
    id: 'roster',
    code: 'IAM-05',
    label: 'People & Access',
    short: 'People & ACL',
    blurb: 'Roster, lab progress, account provisioning, and permission matrix.',
    audience: 'faculty',
  },
  {
    id: 'trainer',
    code: 'LAB-06',
    label: 'NMS Lab Console',
    short: 'Lab Console',
    blurb: 'Hands-on SatHub workbench — sandbox or gated guided labs.',
    audience: 'both',
  },
  {
    id: 'profile',
    code: 'ACC-07',
    label: 'My Account',
    short: 'Account',
    blurb: 'Identity profile used on job cards, submissions, and live presence.',
    audience: 'both',
  },
];

export function moduleById(id: PortalModuleId): PortalModule {
  return PORTAL_MODULES.find((m) => m.id === id) ?? PORTAL_MODULES[0];
}

export const FORUM_CHANNELS = [
  { id: 'general', label: 'General', desc: 'Cohort announcements & admin' },
  { id: 'pointing', label: 'Pointing & peaking', desc: 'Az/El, MagN, LOS, job cards' },
  { id: 'rf-chain', label: 'RF chain', desc: 'BUC, LNB, IF, band selection' },
  { id: 'noc', label: 'NOC & alarms', desc: 'Rain fade, ACM, triage language' },
  { id: 'labs', label: 'Lab blockers', desc: 'Sandbox / guided lab stuck points' },
] as const;

export type ForumChannelId = (typeof FORUM_CHANNELS)[number]['id'];

import { can, requirePerm, type Actor } from '../auth/acl';
import { APP_CONFIG } from '../config';
import { keyedDigest, randomToken } from '../lib/digest';
import { storageGet, storageGetJson, storageSetJson } from '../lib/safeStorage';
import type {
  Assignment,
  AssignmentSubmission,
  Quiz,
  QuizAttempt,
  QuizQuestion,
} from './types';

const ASSIGNMENTS_KEY = 'sathub-classroom-assignments-v1';
const SUBMISSIONS_KEY = 'sathub-classroom-submissions-v1';
const QUIZZES_KEY = 'sathub-classroom-quizzes-v1';
const ATTEMPTS_KEY = 'sathub-classroom-attempts-v1';

const ANSWER_SALT = 'sathub-quiz-key-v1';
const MAX_BODY_CHARS = 20_000;

function now() {
  return new Date().toISOString();
}

function uid(prefix: string) {
  return `${prefix}_${randomToken(6)}`;
}

function readJson<T>(key: string, fallback: T): T {
  return storageGetJson(key, fallback);
}

function writeJson(key: string, value: unknown) {
  storageSetJson(key, value);
}

/**
 * Obfuscated answer key. Everything in this app is client-side, so this is
 * protection against casual localStorage snooping, not a cryptographic barrier —
 * but it keeps `correctIndex` out of the stored quiz documents.
 */
function answerDigest(quizId: string, questionId: string, choiceIndex: number): string {
  return keyedDigest(ANSWER_SALT, quizId, questionId, choiceIndex);
}

function isCorrect(quizId: string, q: QuizQuestion, idx: number): boolean {
  if (q.answerHash) return q.answerHash === answerDigest(quizId, q.id, idx);
  /* Legacy unmigrated question */
  return typeof q.correctIndex === 'number' && idx === q.correctIndex;
}

/** Convert caller-supplied/edited questions to stored form: hash + strip index. */
function hashQuestionKeys(quizId: string, questions: QuizQuestion[]): QuizQuestion[] {
  return questions.map((q) => {
    const { correctIndex, answerHash, ...rest } = q;
    const hash =
      answerHash ??
      (typeof correctIndex === 'number' && correctIndex >= 0
        ? answerDigest(quizId, q.id, correctIndex)
        : undefined);
    if (!hash) {
      throw new Error(`Question "${q.prompt.slice(0, 60)}" has no correct answer set.`);
    }
    return { ...rest, answerHash: hash };
  });
}

/** One-time migration: hash + strip any plaintext correctIndex already stored. */
function migrateQuizKeys() {
  const quizzes = readJson<Quiz[]>(QUIZZES_KEY, []);
  let changed = false;
  const next = quizzes.map((quiz) => {
    if (!quiz.questions.some((q) => typeof q.correctIndex === 'number')) return quiz;
    changed = true;
    return { ...quiz, questions: hashQuestionKeys(quiz.id, quiz.questions) };
  });
  if (changed) writeJson(QUIZZES_KEY, next);
}

function seedAssignments(): Assignment[] {
  const stamped = now();
  const due = new Date();
  due.setDate(due.getDate() + 7);
  return [
    {
      id: 'asg_commissioning_report',
      title: 'Commissioning site report',
      instructions:
        'After completing the iSite commissioning lab, write a short field report (150–250 words): terminal/VSAT kit chosen, satellite locked, peak & pole results, and any issues you would raise with NOC.',
      dueAt: due.toISOString(),
      maxScore: 20,
      status: 'published',
      createdBy: 'faculty_demo',
      createdAt: stamped,
      updatedAt: stamped,
    },
    {
      id: 'asg_rain_fade',
      title: 'Rain fade & ACM reflection',
      instructions:
        'Explain in your own words how ACM / FlexACM protects the link during rain fade. Reference what you observed in the Rain Fade lab (ModCod step-down and alarms).',
      dueAt: due.toISOString(),
      maxScore: 15,
      status: 'published',
      createdBy: 'faculty_demo',
      createdAt: stamped,
      updatedAt: stamped,
    },
  ];
}

function seedQuizzes(): Quiz[] {
  const stamped = now();
  const makeQuiz = (
    id: string,
    meta: Omit<Quiz, 'id' | 'questions' | 'createdAt' | 'updatedAt'>,
    raw: Array<[prompt: string, choices: string[], correctIndex: number]>,
  ): Quiz => ({
    id,
    ...meta,
    questions: raw.map(([prompt, choices, correctIndex]) => {
      const qid = uid('qq');
      return { id: qid, prompt, choices, answerHash: answerDigest(id, qid, correctIndex) };
    }),
    createdAt: stamped,
    updatedAt: stamped,
  });
  return [
    makeQuiz(
      'quiz_sathub_basics',
      {
        title: 'SatHub basics quiz',
        description: 'Quick check on platforms, commissioning, and RF chain concepts.',
        timeLimitMin: 15,
        passScore: 70,
        status: 'published',
        createdBy: 'faculty_demo',
      },
      [
        ['Which Evolution NMS module is used for commissioning?', ['iBuilder', 'iMonitor', 'iSite', 'Pulse'], 2],
        ['Peak & pole mainly adjusts…', ['IP addressing', 'Az/El and polarization', 'VLAN tags', 'SNMP community'], 1],
        ['A 1.8 m Ku virtual VSAT kit is…', ['C-band only', 'Dish size × RF band terminal', 'Hub line card', 'QoS profile'], 1],
        ['Rain fade typically causes ACM to…', ['Raise ModCod', 'Step ModCod down', 'Disable BUC', 'Clear Carrier ID'], 1],
        ['Yahoo-purple Alpha Nichi branding aside, Velocity emphasizes…', ['iVantage only', 'Pulse dashboards', 'MDM FlexACM only', 'GLONASS'], 1],
      ],
    ),
    makeQuiz(
      'quiz_rf_chain',
      {
        title: 'BUC / LNB & band quiz',
        description: 'C-band vs Ku-band outdoor chain for virtual VSAT terminals.',
        timeLimitMin: 10,
        passScore: 60,
        status: 'published',
        createdBy: 'faculty_demo',
      },
      [
        ['Typical Ku LNB LO example is…', ['5.15 GHz', '9.75 GHz', '70 MHz', '19.7 GHz IF only'], 1],
        ['C-band BUC power options in the trainer include…', ['2W only', '5W / 10W / 20W / 40W', '100W fixed', 'No BUC'], 1],
        ['Dish sizes in the virtual VSAT catalog are…', ['0.6 / 0.9 / 1.0 m', '1.2 / 1.8 / 2.4 m', '3.7 / 4.5 / 7.3 m', 'Any random'], 1],
      ],
    ),
  ];
}

function ensureSeeded() {
  if (!storageGet(ASSIGNMENTS_KEY)) {
    writeJson(ASSIGNMENTS_KEY, seedAssignments());
  }
  if (!storageGet(QUIZZES_KEY)) {
    writeJson(QUIZZES_KEY, seedQuizzes());
  } else {
    migrateQuizKeys();
  }
  if (!storageGet(SUBMISSIONS_KEY)) {
    writeJson(SUBMISSIONS_KEY, [] as AssignmentSubmission[]);
  }
  if (!storageGet(ATTEMPTS_KEY)) {
    writeJson(ATTEMPTS_KEY, [] as QuizAttempt[]);
  }
}

/* Faculty-side readers (grade/manage) see everything; students see their own. */
function isAssessmentStaff(actor: Actor | null | undefined): boolean {
  return (
    !!actor &&
    (can(actor.permissions, 'classroom:grade') || can(actor.permissions, 'classroom:manage'))
  );
}

export function listAssignments(actor: Actor | null = null): Assignment[] {
  ensureSeeded();
  const all = readJson<Assignment[]>(ASSIGNMENTS_KEY, []).sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt),
  );
  /* Drafts are staff-only at the store level, not just filtered in the UI. */
  return isAssessmentStaff(actor) ? all : all.filter((a) => a.status !== 'draft');
}

export function saveAssignment(
  actor: Actor,
  input: Omit<Assignment, 'id' | 'createdAt' | 'updatedAt' | 'createdBy'> & { id?: string },
): Assignment {
  requirePerm(actor, 'classroom:manage');
  ensureSeeded();
  const all = listAssignments(actor);
  const stamped = now();
  if (input.id) {
    const next = all.map((a) =>
      a.id === input.id
        ? { ...a, ...input, id: a.id, createdBy: a.createdBy, createdAt: a.createdAt, updatedAt: stamped }
        : a,
    );
    writeJson(ASSIGNMENTS_KEY, next);
    return next.find((a) => a.id === input.id)!;
  }
  const created: Assignment = {
    id: uid('asg'),
    title: input.title.slice(0, 200),
    instructions: input.instructions.slice(0, MAX_BODY_CHARS),
    dueAt: input.dueAt,
    maxScore: Math.max(0, Math.min(1000, input.maxScore)),
    status: input.status,
    createdBy: actor.id,
    createdAt: stamped,
    updatedAt: stamped,
  };
  writeJson(ASSIGNMENTS_KEY, [created, ...all]);
  return created;
}

export function deleteAssignment(actor: Actor, id: string) {
  requirePerm(actor, 'classroom:manage');
  writeJson(
    ASSIGNMENTS_KEY,
    listAssignments(actor).filter((a) => a.id !== id),
  );
  writeJson(
    SUBMISSIONS_KEY,
    readJson<AssignmentSubmission[]>(SUBMISSIONS_KEY, []).filter((s) => s.assignmentId !== id),
  );
}

export function listSubmissions(actor: Actor, assignmentId?: string): AssignmentSubmission[] {
  ensureSeeded();
  const all = readJson<AssignmentSubmission[]>(SUBMISSIONS_KEY, []);
  const scoped = isAssessmentStaff(actor) ? all : all.filter((s) => s.studentId === actor?.id);
  return assignmentId ? scoped.filter((s) => s.assignmentId === assignmentId) : scoped;
}

export function getStudentSubmission(actor: Actor, assignmentId: string) {
  return listSubmissions(actor, assignmentId).find((s) => s.studentId === actor.id) ?? null;
}

export function isAssignmentAccepting(assignment: Assignment): boolean {
  if (assignment.status === 'closed' || assignment.status === 'draft') return false;
  if (assignment.status !== 'published') return false;
  return new Date(assignment.dueAt).getTime() >= Date.now();
}

export function isQuizAccepting(quiz: Quiz): boolean {
  return quiz.status === 'published';
}

export function submitAssignment(
  actor: Actor,
  input: { assignmentId: string; body: string },
): AssignmentSubmission {
  requirePerm(actor, 'classroom:submit');
  ensureSeeded();
  const assignment = listAssignments(actor).find((a) => a.id === input.assignmentId);
  if (!assignment) throw new Error('Assignment not found');
  if (!isAssignmentAccepting(assignment)) {
    throw new Error(
      assignment.status === 'closed'
        ? 'Assignment is closed.'
        : assignment.status === 'draft'
          ? 'Assignment is not published.'
          : 'Assignment due date has passed.',
    );
  }
  const body = input.body.slice(0, MAX_BODY_CHARS);
  const all = readJson<AssignmentSubmission[]>(SUBMISSIONS_KEY, []);
  const existing = all.find((s) => s.assignmentId === input.assignmentId && s.studentId === actor.id);
  const stamped = now();
  if (existing) {
    const updated: AssignmentSubmission = {
      ...existing,
      body,
      submittedAt: stamped,
      score: null,
      feedback: '',
      gradedAt: null,
      gradedBy: null,
    };
    writeJson(
      SUBMISSIONS_KEY,
      all.map((s) => (s.id === existing.id ? updated : s)),
    );
    return updated;
  }
  const created: AssignmentSubmission = {
    id: uid('sub'),
    assignmentId: input.assignmentId,
    /* Identity comes from the signed-in actor — never caller-supplied. */
    studentId: actor.id,
    studentName: actor.profile?.fullName?.trim() || actor.username || actor.id,
    body,
    submittedAt: stamped,
    score: null,
    feedback: '',
    gradedAt: null,
    gradedBy: null,
  };
  writeJson(SUBMISSIONS_KEY, [created, ...all]);
  return created;
}

export function gradeSubmission(
  actor: Actor,
  input: {
    submissionId: string;
    score: number;
    feedback: string;
  },
): AssignmentSubmission | null {
  requirePerm(actor, 'classroom:grade');
  const all = readJson<AssignmentSubmission[]>(SUBMISSIONS_KEY, []);
  const assignments = listAssignments(actor);
  const stamped = now();
  let updated: AssignmentSubmission | null = null;
  const next = all.map((s) => {
    if (s.id !== input.submissionId) return s;
    /* Clamp to the parent assignment's mark range — UI is not the trust boundary. */
    const max = assignments.find((a) => a.id === s.assignmentId)?.maxScore ?? 100;
    const score = Math.max(0, Math.min(max, Math.round(input.score)));
    updated = {
      ...s,
      score,
      feedback: input.feedback.slice(0, 4000),
      gradedAt: stamped,
      gradedBy: actor.id,
    };
    return updated;
  });
  writeJson(SUBMISSIONS_KEY, next);
  return updated;
}

export function listQuizzes(actor: Actor | null = null): Quiz[] {
  ensureSeeded();
  const all = readJson<Quiz[]>(QUIZZES_KEY, []).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return isAssessmentStaff(actor) ? all : all.filter((q) => q.status !== 'draft');
}

export function saveQuiz(
  actor: Actor,
  input: Omit<Quiz, 'id' | 'createdAt' | 'updatedAt' | 'createdBy'> & { id?: string },
): Quiz {
  requirePerm(actor, 'classroom:manage');
  ensureSeeded();
  const all = listQuizzes(actor);
  const stamped = now();
  const quizId = input.id ?? uid('quiz');
  /* Persist answer hashes only — plaintext correctIndex never hits storage. */
  const questions = hashQuestionKeys(quizId, input.questions);
  if (input.id) {
    const next = all.map((q) =>
      q.id === input.id
        ? {
            ...q,
            ...input,
            id: q.id,
            questions,
            createdBy: q.createdBy,
            createdAt: q.createdAt,
            updatedAt: stamped,
          }
        : q,
    );
    writeJson(QUIZZES_KEY, next);
    return next.find((q) => q.id === input.id)!;
  }
  const created: Quiz = {
    id: quizId,
    title: input.title.slice(0, 200),
    description: input.description.slice(0, 2000),
    timeLimitMin: Math.max(1, Math.min(480, input.timeLimitMin)),
    passScore: Math.max(0, Math.min(100, input.passScore)),
    status: input.status,
    questions,
    createdBy: actor.id,
    createdAt: stamped,
    updatedAt: stamped,
  };
  writeJson(QUIZZES_KEY, [created, ...all]);
  return created;
}

export function deleteQuiz(actor: Actor, id: string) {
  requirePerm(actor, 'classroom:manage');
  writeJson(
    QUIZZES_KEY,
    listQuizzes(actor).filter((q) => q.id !== id),
  );
  writeJson(
    ATTEMPTS_KEY,
    readJson<QuizAttempt[]>(ATTEMPTS_KEY, []).filter((a) => a.quizId !== id),
  );
}

export function listAttempts(actor: Actor, quizId?: string): QuizAttempt[] {
  ensureSeeded();
  const all = readJson<QuizAttempt[]>(ATTEMPTS_KEY, []);
  const scoped = isAssessmentStaff(actor) ? all : all.filter((a) => a.studentId === actor?.id);
  return quizId ? scoped.filter((a) => a.quizId === quizId) : scoped;
}

export function getBestAttempt(actor: Actor, quizId: string): QuizAttempt | null {
  const mine = readJson<QuizAttempt[]>(ATTEMPTS_KEY, []).filter(
    (a) => a.quizId === quizId && a.studentId === actor.id,
  );
  if (!mine.length) return null;
  return [...mine].sort((a, b) => b.score - a.score)[0];
}

export function submitQuizAttempt(
  actor: Actor,
  input: { quizId: string; answers: number[] },
): QuizAttempt {
  requirePerm(actor, 'classroom:submit');
  ensureSeeded();
  const quiz = listQuizzes(actor).find((q) => q.id === input.quizId);
  if (!quiz) throw new Error('Quiz not found');
  if (!isQuizAccepting(quiz)) throw new Error('Quiz is not open for attempts.');

  const prior = readJson<QuizAttempt[]>(ATTEMPTS_KEY, []).filter(
    (a) => a.quizId === input.quizId && a.studentId === actor.id,
  );
  if (prior.length >= APP_CONFIG.maxQuizAttempts) {
    throw new Error(`Attempt limit reached (${APP_CONFIG.maxQuizAttempts}). Contact faculty for a reset.`);
  }

  let correct = 0;
  quiz.questions.forEach((q, i) => {
    if (isCorrect(quiz.id, q, input.answers[i])) correct += 1;
  });
  const maxScore = quiz.questions.length;
  const scorePct = maxScore ? Math.round((correct / maxScore) * 100) : 0;
  const attempt: QuizAttempt = {
    id: uid('att'),
    quizId: input.quizId,
    studentId: actor.id,
    studentName: actor.profile?.fullName?.trim() || actor.username || actor.id,
    answers: input.answers.map((a) => Math.trunc(a)),
    score: scorePct,
    maxScore: 100,
    passed: scorePct >= quiz.passScore,
    submittedAt: now(),
  };
  writeJson(ATTEMPTS_KEY, [attempt, ...readJson<QuizAttempt[]>(ATTEMPTS_KEY, [])]);
  return attempt;
}

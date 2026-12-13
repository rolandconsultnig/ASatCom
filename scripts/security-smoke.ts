/**
 * Security smoke test for the client-side stores.
 * Run: npx vite-node scripts/security-smoke.ts
 * Shims localStorage, then exercises auth + ACL invariants.
 */

const store = new Map<string, string>();
(globalThis as Record<string, unknown>).localStorage = {
  getItem: (k: string) => (store.has(k) ? store.get(k) : null),
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: (i: number) => [...store.keys()][i] ?? null,
  get length() {
    return store.size;
  },
} as Storage;

const {
  ensureAuthReady,
  authenticate,
  currentUser,
  getSession,
  setSession,
  loadUsers,
  updateUserAcl,
  logout,
} = await import('../src/auth/store');
const { saveQuiz, submitQuizAttempt, submitAssignment, listSubmissions, deleteAssignment, saveAssignment, gradeSubmission } =
  await import('../src/classroom/store');
const { createThread, publishLecture, setLiveStatus } = await import('../src/lms/store');
const { markLabPassed, clearLabProgress } = await import('../src/sim/storage');

let pass = 0;
let fail = 0;
function check(name: string, cond: boolean) {
  if (cond) {
    pass += 1;
    console.log(`  ok   ${name}`);
  } else {
    fail += 1;
    console.log(`  FAIL ${name}`);
  }
}
async function throwsAcl(fn: () => unknown): Promise<boolean> {
  try {
    await fn();
    return false;
  } catch (e) {
    return e instanceof Error && e.message.startsWith('ACL denied');
  }
}

console.log('== auth ==');
await ensureAuthReady();

const badLogin = await authenticate('nosuchuser', 'whatever123');
check('unknown user → generic error', !badLogin.ok && badLogin.error === 'Invalid username or password.');

const wrongPass = await authenticate('lecturer', 'wrong-password');
check('wrong password → same generic error', !wrongPass.ok && wrongPass.error === 'Invalid username or password.');

const facultyLogin = await authenticate('lecturer', 'faculty123');
check('faculty login works', facultyLogin.ok);
check('session has token', Boolean(getSession()?.token));
check('currentUser resolves', currentUser()?.username === 'lecturer');

/* Session forgery: attacker writes a session with just the faculty id. */
setSession({ userId: 'faculty_demo', token: 'forged', expiresAt: Date.now() + 3600_000 });
check('forged session rejected', currentUser() === null);

const studentLogin = await authenticate('student', 'student123');
check('student login works', studentLogin.ok);
const student = currentUser()!;
const faculty = facultyLogin.ok ? facultyLogin.user : null;
check('faculty actor available', !!faculty);

console.log('== ACL revocation sticks ==');
const reduced = await updateUserAcl(faculty!, student.id, {
  permissions: ['profile:edit'],
});
check('acl patch applied', reduced?.permissions.length === 1);
check('revoked perms not restored on load', loadUsers().find((u) => u.id === student.id)?.permissions.length === 1);
await updateUserAcl(faculty!, student.id, { permissions: undefined as never });
const restored = await updateUserAcl(faculty!, student.id, {
  permissions: ['profile:edit', 'classroom:submit', 'classroom:view', 'labs:enter', 'labs:assess', 'progress:view_own', 'trainer:enter', 'sandbox:enter', 'lms:view', 'lms:post'],
});
check('perms restored for tests', restored?.permissions.length === 10);

console.log('== store-level ACL ==');
check(
  'student cannot save assignment',
  await throwsAcl(() =>
    saveAssignment(student, { title: 'x', instructions: 'y', dueAt: new Date().toISOString(), maxScore: 10, status: 'published' }),
  ),
);
check(
  'student cannot delete assignment',
  await throwsAcl(() => deleteAssignment(student, 'asg_commissioning_report')),
);
check(
  'student cannot publish lecture',
  await throwsAcl(() =>
    publishLecture(student, { title: 'x', description: 'y', durationMin: 5, level: 'intro', youtubeId: null, transcript: '', tags: [] }),
  ),
);
check('student cannot go live', await throwsAcl(() => setLiveStatus(student, 'live_office_hours', 'live')));
check(
  'student cannot grade',
  await throwsAcl(() => gradeSubmission(student, { submissionId: 'sub_x', score: 10, feedback: '' })),
);
check(
  'student cannot reset progress',
  await throwsAcl(() => clearLabProgress(student, student.id)),
);
check(
  'unauthenticated actor denied',
  await throwsAcl(() => createThread(null as never, { title: 't', body: 'b', tags: [], channel: 'general' })),
);

console.log('== identity binding ==');
const sub = submitAssignment(student, { assignmentId: 'asg_commissioning_report', body: 'my report' });
check('submission bound to actor', sub.studentId === student.id);
const thread = createThread(student, { title: 'hello', body: 'world', tags: [], channel: 'pointing' });
check('thread bound to actor', thread.authorId === student.id && thread.authorRole === 'student');
check('channel sanitized', thread.channel === 'pointing');
const thread2 = createThread(student, { title: 't2', body: 'b2', tags: [], channel: '../../etc' });
check('bad channel → general', thread2.channel === 'general');

console.log('== quiz answer keys ==');
const quiz = saveQuiz(faculty!, {
  title: 'Test quiz',
  description: 'd',
  timeLimitMin: 5,
  passScore: 50,
  status: 'published',
  questions: [
    { id: 'q1', prompt: 'p1', choices: ['a', 'b'], correctIndex: 1 },
    { id: 'q2', prompt: 'p2', choices: ['a', 'b'], correctIndex: 0 },
  ],
});
const stored = JSON.parse(store.get('sathub-classroom-quizzes-v1')!) as { questions: { answerHash?: string; correctIndex?: number }[] }[];
check('no plaintext correctIndex stored', stored.every((q) => q.questions.every((qq) => qq.correctIndex === undefined)));
check('answerHash stored', stored.find((q) => q.questions[0].answerHash) !== undefined);

const attempt = submitQuizAttempt(student, { quizId: quiz.id, answers: [1, 0] });
check('correct answers score 100', attempt.score === 100 && attempt.passed);
const attempt2 = submitQuizAttempt(student, { quizId: quiz.id, answers: [0, 1] });
check('wrong answers score 0', attempt2.score === 0);

console.log('== attempt cap ==');
let capped = false;
try {
  for (let i = 0; i < 4; i++) submitQuizAttempt(student, { quizId: quiz.id, answers: [0, 0] });
} catch {
  capped = true;
}
check('attempt cap enforced', capped || loadAttemptsCount() === 5);
function loadAttemptsCount() {
  return (JSON.parse(store.get('sathub-classroom-attempts-v1')!) as { studentId: string }[]).filter(
    (a) => a.studentId === student.id,
  ).length;
}

console.log('== submissions privacy ==');
const studentSubs = listSubmissions(student, 'asg_commissioning_report');
check('student sees only own submissions', studentSubs.every((s) => s.studentId === student.id));

console.log('== lab progress ==');
const prog = markLabPassed('acquisition', student);
check('markLabPassed bound to actor', Boolean(prog['acquisition']?.passed));

logout();
check('logout clears session', getSession() === null);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

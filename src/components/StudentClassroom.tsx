import { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import {
  getBestAttempt,
  getStudentSubmission,
  isAssignmentAccepting,
  isQuizAccepting,
  listAssignments,
  listQuizzes,
  submitAssignment,
  submitQuizAttempt,
} from '../classroom/store';
import type { Quiz } from '../classroom/types';
import { inputCls } from '../sim/helpers';
import { Field } from './Field';

function fmtDue(iso: string) {
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

function fmtCountdown(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function StudentClassroom() {
  const { user, has } = useAuth();
  const [tab, setTab] = useState<'assignments' | 'quizzes'>('assignments');
  const [selectedAsg, setSelectedAsg] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [msg, setMsg] = useState('');
  const [quizId, setQuizId] = useState<string | null>(null);
  const [answers, setAnswers] = useState<number[]>([]);
  const [lastScore, setLastScore] = useState('');
  const [tick, setTick] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const autoSubmitRef = useRef(false);
  const answersRef = useRef<number[]>([]);
  const quizRef = useRef<Quiz | null>(null);

  const assignments = useMemo(
    () => listAssignments(user).filter((a) => a.status === 'published' || a.status === 'closed'),
    [tick],
  );
  const quizzes = useMemo(
    () => listQuizzes(user).filter((q) => q.status === 'published' || q.status === 'closed'),
    [tick],
  );

  const asg = assignments.find((a) => a.id === selectedAsg) ?? null;
  const existing = asg && user ? getStudentSubmission(user, asg.id) : null;
  const activeQuiz: Quiz | null = quizzes.find((q) => q.id === quizId) ?? null;
  const asgOpen = asg ? isAssignmentAccepting(asg) : false;
  const asgOverdue = asg ? asg.status === 'published' && new Date(asg.dueAt).getTime() < Date.now() : false;

  answersRef.current = answers;
  quizRef.current = activeQuiz;

  const finishQuiz = (force = false) => {
    const quiz = quizRef.current;
    if (!quiz || !user || !has('classroom:submit')) return;
    const ans = answersRef.current;
    if (!force && ans.some((a) => a < 0)) {
      setLastScore('Answer every question before submitting.');
      return;
    }
    try {
      const attempt = submitQuizAttempt(user, {
        quizId: quiz.id,
        answers: ans.map((a) => (a < 0 ? -1 : a)),
      });
      setLastScore(
        `${force ? 'Time up · ' : ''}Score ${attempt.score}% · ${attempt.passed ? 'PASS' : 'FAIL'} (pass mark ${quiz.passScore}%)`,
      );
      setSecondsLeft(null);
      setQuizId(null);
      setTick((t) => t + 1);
    } catch (err) {
      setLastScore(err instanceof Error ? err.message : 'Quiz submit failed.');
    }
  };

  useEffect(() => {
    if (!quizId || secondsLeft == null) return;
    if (secondsLeft <= 0) {
      if (!autoSubmitRef.current) {
        autoSubmitRef.current = true;
        finishQuiz(true);
      }
      return;
    }
    const id = window.setTimeout(() => setSecondsLeft((s) => (s == null ? s : s - 1)), 1000);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quizId, secondsLeft]);

  if (!user || !has('classroom:view')) {
    return <div className="card p-4 text-[13px] text-[var(--bad-text)]">ACL denied: classroom:view</div>;
  }

  const openAssignment = (id: string) => {
    setSelectedAsg(id);
    const sub = getStudentSubmission(user, id);
    setDraft(sub?.body ?? '');
    setMsg('');
  };

  const saveSubmit = () => {
    if (!asg || !has('classroom:submit')) return;
    if (!asgOpen) {
      setMsg(asgOverdue ? 'Due date has passed — submissions are closed.' : 'This assignment is closed.');
      return;
    }
    if (!draft.trim()) {
      setMsg('Write your answer before submitting.');
      return;
    }
    try {
      submitAssignment(user, {
        assignmentId: asg.id,
        body: draft.trim(),
      });
      setMsg('Assignment submitted. Lecturer can grade it from the faculty portal.');
      setTick((t) => t + 1);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Submit failed.');
    }
  };

  const startQuiz = (id: string) => {
    const q = quizzes.find((x) => x.id === id);
    if (!q || !isQuizAccepting(q)) {
      setLastScore('Quiz is not open.');
      return;
    }
    autoSubmitRef.current = false;
    setQuizId(id);
    setAnswers(q.questions.map(() => -1));
    setLastScore('');
    setSecondsLeft(Math.max(60, q.timeLimitMin * 60));
  };

  return (
    <section className="card p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="mono text-[11px] text-[var(--muted2)]">ASM-04</div>
          <h2 className="font-bold text-[16px]">Assessments · work orders &amp; quizzes</h2>
          <p className="text-[12px] text-[var(--muted)] mt-0.5">
            Graded field reports and timed competency checks. Submissions feed the faculty markbook.
          </p>
        </div>
        <div className="flex gap-1 p-1 rounded-xl border border-[var(--line)] bg-[var(--surface)]">
          {(['assignments', 'quizzes'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => {
                setTab(t);
                setSelectedAsg(null);
                setQuizId(null);
                setSecondsLeft(null);
              }}
              className={`px-3 py-1.5 rounded-lg text-[12px] font-semibold ${
                tab === t ? 'btn-plat' : 'text-[var(--muted)]'
              }`}
            >
              {t === 'assignments' ? 'Work orders' : 'Timed quizzes'}
            </button>
          ))}
        </div>
      </div>

      {tab === 'assignments' && !asg && (
        <div className="space-y-2">
          {assignments.map((a) => {
            const sub = getStudentSubmission(user, a.id);
            const open = isAssignmentAccepting(a);
            const overdue = a.status === 'published' && new Date(a.dueAt).getTime() < Date.now();
            return (
              <button
                key={a.id}
                type="button"
                onClick={() => openAssignment(a.id)}
                className="w-full text-left rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 py-3 hover:border-[var(--accent-border)]"
              >
                <div className="flex flex-wrap justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[14px]">{a.title}</div>
                    <div className="text-[12px] text-[var(--muted)] mt-0.5">
                      Due {fmtDue(a.dueAt)} · Max {a.maxScore}
                      {overdue ? ' · Overdue' : open ? '' : ' · Closed'}
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold px-2 py-1 rounded-full border border-[var(--line)]">
                    {sub ? (sub.score != null ? `Graded ${sub.score}/${a.maxScore}` : 'Submitted') : open ? 'Not started' : 'Closed'}
                  </span>
                </div>
              </button>
            );
          })}
          {assignments.length === 0 && <p className="text-[13px] text-[var(--muted)]">No published assignments yet.</p>}
        </div>
      )}

      {tab === 'assignments' && asg && (
        <div className="space-y-3">
          <button type="button" className="text-[12px] underline text-[var(--accent-text)]" onClick={() => setSelectedAsg(null)}>
            ← All assignments
          </button>
          <h3 className="font-bold text-[15px]">{asg.title}</h3>
          <p className="text-[13px] text-[var(--muted)] whitespace-pre-wrap">{asg.instructions}</p>
          <p className="text-[12px] mono text-[var(--muted2)]">
            Due {fmtDue(asg.dueAt)} · Max score {asg.maxScore}
            {asgOverdue ? ' · Past due' : asgOpen ? ' · Open' : ' · Closed'}
          </p>
          {existing?.score != null && (
            <div className="rounded-lg border border-[var(--ok-border)] bg-[var(--ok-bg)] px-3 py-2 text-[13px] text-[var(--ok-text)]">
              Grade: {existing.score}/{asg.maxScore}
              {existing.feedback ? ` — ${existing.feedback}` : ''}
            </div>
          )}
          <Field label="Your submission">
            <textarea
              className={inputCls()}
              rows={7}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              disabled={!asgOpen || !has('classroom:submit')}
              placeholder="Type your answer here…"
            />
          </Field>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={saveSubmit}
              disabled={!asgOpen || !has('classroom:submit')}
              className="btn-plat px-4 py-2.5 text-[13px] disabled:opacity-40"
            >
              {existing ? 'Resubmit' : 'Submit assignment'}
            </button>
          </div>
          {msg && <p className="text-[12px] text-[var(--accent-text)]">{msg}</p>}
        </div>
      )}

      {tab === 'quizzes' && !activeQuiz && (
        <div className="space-y-2">
          {lastScore && !quizId && <p className="text-[13px] font-semibold text-[var(--accent-text)]">{lastScore}</p>}
          {quizzes.map((q) => {
            const best = getBestAttempt(user, q.id);
            const open = isQuizAccepting(q);
            return (
              <div key={q.id} className="rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 py-3">
                <div className="flex flex-wrap justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[14px]">{q.title}</div>
                    <p className="text-[12px] text-[var(--muted)] mt-0.5">{q.description}</p>
                    <p className="text-[11px] mono text-[var(--muted2)] mt-1">
                      {q.questions.length} questions · {q.timeLimitMin} min timed · Pass {q.passScore}%
                    </p>
                  </div>
                  <div className="text-right">
                    {best && (
                      <div className="text-[12px] font-semibold mb-2">
                        Best {best.score}% {best.passed ? '· PASS' : '· FAIL'}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => startQuiz(q.id)}
                      disabled={!open || !has('classroom:submit')}
                      className="btn-plat px-3 py-2 text-[12px] disabled:opacity-40"
                    >
                      {best ? 'Retake quiz' : 'Start quiz'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
          {quizzes.length === 0 && <p className="text-[13px] text-[var(--muted)]">No published quizzes yet.</p>}
        </div>
      )}

      {tab === 'quizzes' && activeQuiz && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              className="text-[12px] underline text-[var(--accent-text)]"
              onClick={() => {
                setQuizId(null);
                setSecondsLeft(null);
              }}
            >
              ← Abandon quiz
            </button>
            {secondsLeft != null && (
              <div
                className={`mono text-[14px] font-bold px-3 py-1.5 rounded-lg border ${
                  secondsLeft <= 60
                    ? 'border-[var(--bad-border,var(--line))] text-[var(--bad-text)]'
                    : 'border-[var(--line)]'
                }`}
              >
                Time left {fmtCountdown(secondsLeft)}
              </div>
            )}
          </div>
          <h3 className="font-bold text-[15px]">{activeQuiz.title}</h3>
          {activeQuiz.questions.map((q, qi) => (
            <div key={q.id} className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3">
              <div className="font-semibold text-[13px]">
                {qi + 1}. {q.prompt}
              </div>
              <div className="mt-2 space-y-1.5">
                {q.choices.map((c, ci) => (
                  <label key={ci} className="flex items-center gap-2 text-[13px] cursor-pointer">
                    <input
                      type="radio"
                      name={`q-${q.id}`}
                      checked={answers[qi] === ci}
                      onChange={() => setAnswers((prev) => prev.map((v, i) => (i === qi ? ci : v)))}
                    />
                    <span>{c}</span>
                  </label>
                ))}
              </div>
            </div>
          ))}
          <button type="button" onClick={() => finishQuiz(false)} className="btn-plat px-4 py-2.5 text-[13px]">
            Submit quiz
          </button>
        </div>
      )}
    </section>
  );
}

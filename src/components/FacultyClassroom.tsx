import { useMemo, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import {
  deleteAssignment,
  deleteQuiz,
  gradeSubmission,
  listAssignments,
  listAttempts,
  listQuizzes,
  listSubmissions,
  saveAssignment,
  saveQuiz,
} from '../classroom/store';
import type { Assignment, AssignmentStatus, Quiz, QuizQuestion, QuizStatus } from '../classroom/types';
import { inputCls } from '../sim/helpers';
import { Field } from './Field';

function fmtDue(iso: string) {
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

function toLocalInput(iso: string) {
  try {
    const d = new Date(iso);
    const pad = (n: number) => n.toString().padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  } catch {
    return '';
  }
}

const emptyAsg = {
  title: '',
  instructions: '',
  dueAt: '',
  maxScore: '20',
  status: 'published' as AssignmentStatus,
};

const emptyQuizMeta = {
  title: '',
  description: '',
  timeLimitMin: '15',
  passScore: '70',
  status: 'published' as QuizStatus,
  prompt: '',
  choices: 'Option A\nOption B\nOption C\nOption D',
  correctIndex: '0',
};

export function FacultyClassroom() {
  const { user, has } = useAuth();
  const [tab, setTab] = useState<'assignments' | 'quizzes' | 'grade'>('assignments');
  const [tick, setTick] = useState(0);
  const [msg, setMsg] = useState('');

  const [editingAsgId, setEditingAsgId] = useState<string | null>(null);
  const [asgForm, setAsgForm] = useState(emptyAsg);

  const [editingQuizId, setEditingQuizId] = useState<string | null>(null);
  const [quizForm, setQuizForm] = useState(emptyQuizMeta);
  const [draftQuestions, setDraftQuestions] = useState<QuizQuestion[]>([]);

  const [gradeAsgId, setGradeAsgId] = useState('');
  const [gradeSubId, setGradeSubId] = useState('');
  const [gradeScore, setGradeScore] = useState('');
  const [gradeFeedback, setGradeFeedback] = useState('');

  const assignments = useMemo(() => listAssignments(user), [tick]);
  const quizzes = useMemo(() => listQuizzes(user), [tick]);
  const submissions = useMemo(() => (gradeAsgId && user ? listSubmissions(user, gradeAsgId) : []), [tick, gradeAsgId, user]);

  if (!user || !has('classroom:view')) {
    return <div className="card p-4 text-[13px] text-[var(--bad-text)]">ACL denied: classroom:view</div>;
  }

  const resetAsgForm = () => {
    setEditingAsgId(null);
    setAsgForm(emptyAsg);
  };

  const resetQuizForm = () => {
    setEditingQuizId(null);
    setDraftQuestions([]);
    setQuizForm(emptyQuizMeta);
  };

  const loadAssignment = (a: Assignment) => {
    setEditingAsgId(a.id);
    setAsgForm({
      title: a.title,
      instructions: a.instructions,
      dueAt: toLocalInput(a.dueAt),
      maxScore: String(a.maxScore),
      status: a.status,
    });
    setMsg(`Editing assignment: ${a.title}`);
  };

  const loadQuiz = (q: Quiz) => {
    setEditingQuizId(q.id);
    setDraftQuestions(q.questions.map((qq) => ({ ...qq, choices: [...qq.choices] })));
    setQuizForm({
      ...emptyQuizMeta,
      title: q.title,
      description: q.description,
      timeLimitMin: String(q.timeLimitMin),
      passScore: String(q.passScore),
      status: q.status,
    });
    setMsg(`Editing quiz: ${q.title}`);
  };

  const saveAsg = () => {
    if (!has('classroom:manage')) return;
    if (!asgForm.title.trim() || !asgForm.instructions.trim()) {
      setMsg('Title and instructions are required.');
      return;
    }
    const due = asgForm.dueAt || new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 16);
    saveAssignment(user, {
      id: editingAsgId ?? undefined,
      title: asgForm.title.trim(),
      instructions: asgForm.instructions.trim(),
      dueAt: new Date(due).toISOString(),
      maxScore: Number(asgForm.maxScore) || 20,
      status: asgForm.status,
    });
    setMsg(editingAsgId ? 'Assignment updated.' : 'Assignment saved.');
    resetAsgForm();
    setTick((t) => t + 1);
  };

  const setAsgStatus = (a: Assignment, status: AssignmentStatus) => {
    if (!has('classroom:manage')) return;
    saveAssignment(user, {
      id: a.id,
      title: a.title,
      instructions: a.instructions,
      dueAt: a.dueAt,
      maxScore: a.maxScore,
      status,
    });
    setMsg(`Assignment “${a.title}” → ${status}`);
    setTick((t) => t + 1);
  };

  const addQuestion = () => {
    const choices = quizForm.choices
      .split('\n')
      .map((c) => c.trim())
      .filter(Boolean);
    if (!quizForm.prompt.trim() || choices.length < 2) {
      setMsg('Question needs a prompt and at least 2 choices (one per line).');
      return;
    }
    const correctIndex = Math.min(choices.length - 1, Math.max(0, Number(quizForm.correctIndex) || 0));
    setDraftQuestions((prev) => [
      ...prev,
      {
        id: `qq_${crypto.randomUUID().slice(0, 8)}`,
        prompt: quizForm.prompt.trim(),
        choices,
        correctIndex,
      },
    ]);
    setQuizForm((f) => ({ ...f, prompt: '', choices: 'Option A\nOption B\nOption C\nOption D', correctIndex: '0' }));
    setMsg(`Question added (${draftQuestions.length + 1} total).`);
  };

  const saveQuizForm = () => {
    if (!has('classroom:manage')) return;
    if (!quizForm.title.trim() || draftQuestions.length === 0) {
      setMsg('Quiz needs a title and at least one question.');
      return;
    }
    saveQuiz(user, {
      id: editingQuizId ?? undefined,
      title: quizForm.title.trim(),
      description: quizForm.description.trim(),
      timeLimitMin: Number(quizForm.timeLimitMin) || 15,
      passScore: Number(quizForm.passScore) || 70,
      status: quizForm.status,
      questions: draftQuestions,
    });
    setMsg(editingQuizId ? 'Quiz updated.' : 'Quiz saved.');
    resetQuizForm();
    setTick((t) => t + 1);
  };

  const setQuizStatus = (q: Quiz, status: QuizStatus) => {
    if (!has('classroom:manage')) return;
    saveQuiz(user, {
      id: q.id,
      title: q.title,
      description: q.description,
      timeLimitMin: q.timeLimitMin,
      passScore: q.passScore,
      status,
      questions: q.questions,
    });
    setMsg(`Quiz “${q.title}” → ${status}`);
    setTick((t) => t + 1);
  };

  const applyGrade = () => {
    if (!has('classroom:grade') || !gradeSubId) return;
    const asg = assignments.find((a) => a.id === gradeAsgId);
    const score = Number(gradeScore);
    if (!asg || Number.isNaN(score)) {
      setMsg('Select a submission and enter a numeric score.');
      return;
    }
    gradeSubmission(user, {
      submissionId: gradeSubId,
      score,
      feedback: gradeFeedback.trim(),
    });
    setMsg('Submission graded.');
    setGradeScore('');
    setGradeFeedback('');
    setTick((t) => t + 1);
  };

  return (
    <section className="card p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="mono text-[11px] text-[var(--muted2)]">ASM-04 · Faculty</div>
          <h2 className="font-bold text-[16px]">Assessments control · markbook</h2>
          <p className="text-[12px] text-[var(--muted)] mt-0.5">Author work orders, publish timed quizzes, grade submissions.</p>
        </div>
        <div className="flex gap-1 p-1 rounded-xl border border-[var(--line)] bg-[var(--surface)]">
          {([
            ['assignments', 'Work orders'],
            ['quizzes', 'Quizzes'],
            ['grade', 'Markbook'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`px-3 py-1.5 rounded-lg text-[12px] font-semibold ${tab === id ? 'btn-faculty' : 'text-[var(--muted)]'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {msg && (
        <div className="rounded-lg px-3 py-2 text-[13px]" style={{ background: 'var(--faculty-accent-dim)', color: 'var(--faculty-accent-text)' }}>
          {msg}
        </div>
      )}

      {tab === 'assignments' && (
        <div className="grid lg:grid-cols-2 gap-4">
          <div className="space-y-3">
            <h3 className="font-semibold text-[14px]">{editingAsgId ? 'Edit assignment' : 'Create assignment'}</h3>
            {!has('classroom:manage') && <p className="text-[12px] text-[var(--bad-text)]">ACL denied: classroom:manage</p>}
            <Field label="Title">
              <input className={inputCls()} value={asgForm.title} onChange={(e) => setAsgForm({ ...asgForm, title: e.target.value })} />
            </Field>
            <Field label="Instructions">
              <textarea className={inputCls()} rows={5} value={asgForm.instructions} onChange={(e) => setAsgForm({ ...asgForm, instructions: e.target.value })} />
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Due (local)">
                <input
                  type="datetime-local"
                  className={inputCls()}
                  value={asgForm.dueAt}
                  onChange={(e) => setAsgForm({ ...asgForm, dueAt: e.target.value })}
                />
              </Field>
              <Field label="Max score">
                <input className={inputCls()} value={asgForm.maxScore} onChange={(e) => setAsgForm({ ...asgForm, maxScore: e.target.value })} />
              </Field>
            </div>
            <Field label="Status">
              <select value={asgForm.status} onChange={(e) => setAsgForm({ ...asgForm, status: e.target.value as AssignmentStatus })}>
                <option value="draft">Draft</option>
                <option value="published">Published</option>
                <option value="closed">Closed</option>
              </select>
            </Field>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={!has('classroom:manage')} onClick={saveAsg} className="btn-faculty px-4 py-2.5 text-[13px] disabled:opacity-40">
                {editingAsgId ? 'Update assignment' : 'Save assignment'}
              </button>
              {editingAsgId && (
                <button type="button" onClick={resetAsgForm} className="px-3 py-2 rounded-lg border border-[var(--line)] text-[12px] font-semibold">
                  Cancel edit
                </button>
              )}
            </div>
          </div>
          <div className="space-y-2">
            <h3 className="font-semibold text-[14px]">Assignment bank</h3>
            {assignments.map((a) => (
              <div key={a.id} className="rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 py-2.5">
                <div className="flex flex-wrap justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[13px]">{a.title}</div>
                    <div className="text-[11px] text-[var(--muted)]">
                      {a.status} · Due {fmtDue(a.dueAt)} · {listSubmissions(user, a.id).length} submissions
                    </div>
                  </div>
                </div>
                {has('classroom:manage') && (
                  <div className="flex flex-wrap gap-2 mt-2">
                    <button type="button" className="text-[11px] underline" style={{ color: 'var(--faculty-accent-text)' }} onClick={() => loadAssignment(a)}>
                      Edit
                    </button>
                    {a.status === 'draft' && (
                      <button type="button" className="text-[11px] underline" style={{ color: 'var(--faculty-accent-text)' }} onClick={() => setAsgStatus(a, 'published')}>
                        Publish
                      </button>
                    )}
                    {a.status === 'published' && (
                      <button type="button" className="text-[11px] underline" style={{ color: 'var(--faculty-accent-text)' }} onClick={() => setAsgStatus(a, 'closed')}>
                        Close
                      </button>
                    )}
                    {a.status === 'closed' && (
                      <button type="button" className="text-[11px] underline" style={{ color: 'var(--faculty-accent-text)' }} onClick={() => setAsgStatus(a, 'published')}>
                        Reopen
                      </button>
                    )}
                    <button
                      type="button"
                      className="text-[11px] underline text-[var(--bad-text)]"
                      onClick={() => {
                        deleteAssignment(user, a.id);
                        if (editingAsgId === a.id) resetAsgForm();
                        setTick((t) => t + 1);
                      }}
                    >
                      Delete
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'quizzes' && (
        <div className="grid lg:grid-cols-2 gap-4">
          <div className="space-y-3">
            <h3 className="font-semibold text-[14px]">{editingQuizId ? 'Edit quiz' : 'Create quiz'}</h3>
            {!has('classroom:manage') && <p className="text-[12px] text-[var(--bad-text)]">ACL denied: classroom:manage</p>}
            <Field label="Title">
              <input className={inputCls()} value={quizForm.title} onChange={(e) => setQuizForm({ ...quizForm, title: e.target.value })} />
            </Field>
            <Field label="Description">
              <input className={inputCls()} value={quizForm.description} onChange={(e) => setQuizForm({ ...quizForm, description: e.target.value })} />
            </Field>
            <div className="grid grid-cols-3 gap-2">
              <Field label="Time (min)">
                <input className={inputCls()} value={quizForm.timeLimitMin} onChange={(e) => setQuizForm({ ...quizForm, timeLimitMin: e.target.value })} />
              </Field>
              <Field label="Pass %">
                <input className={inputCls()} value={quizForm.passScore} onChange={(e) => setQuizForm({ ...quizForm, passScore: e.target.value })} />
              </Field>
              <Field label="Status">
                <select value={quizForm.status} onChange={(e) => setQuizForm({ ...quizForm, status: e.target.value as QuizStatus })}>
                  <option value="draft">Draft</option>
                  <option value="published">Published</option>
                  <option value="closed">Closed</option>
                </select>
              </Field>
            </div>
            <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3 space-y-2">
              <div className="text-[12px] font-semibold">Questions ({draftQuestions.length})</div>
              {draftQuestions.map((q, i) => (
                <div key={q.id} className="text-[11px] flex justify-between gap-2 border-b border-[var(--line)] pb-1">
                  <span>
                    {i + 1}. {q.prompt}
                  </span>
                  <button
                    type="button"
                    className="underline text-[var(--bad-text)] shrink-0"
                    onClick={() => setDraftQuestions((prev) => prev.filter((x) => x.id !== q.id))}
                  >
                    Remove
                  </button>
                </div>
              ))}
              <Field label="Prompt">
                <input className={inputCls()} value={quizForm.prompt} onChange={(e) => setQuizForm({ ...quizForm, prompt: e.target.value })} />
              </Field>
              <Field label="Choices (one per line)">
                <textarea className={inputCls()} rows={4} value={quizForm.choices} onChange={(e) => setQuizForm({ ...quizForm, choices: e.target.value })} />
              </Field>
              <Field label="Correct choice index (0-based)">
                <input className={inputCls()} value={quizForm.correctIndex} onChange={(e) => setQuizForm({ ...quizForm, correctIndex: e.target.value })} />
              </Field>
              <button type="button" onClick={addQuestion} className="px-3 py-2 rounded-lg border border-[var(--line)] text-[12px] font-semibold">
                Add question
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={!has('classroom:manage')} onClick={saveQuizForm} className="btn-faculty px-4 py-2.5 text-[13px] disabled:opacity-40">
                {editingQuizId ? 'Update quiz' : 'Save quiz'}
              </button>
              {editingQuizId && (
                <button type="button" onClick={resetQuizForm} className="px-3 py-2 rounded-lg border border-[var(--line)] text-[12px] font-semibold">
                  Cancel edit
                </button>
              )}
            </div>
          </div>
          <div className="space-y-2">
            <h3 className="font-semibold text-[14px]">Quiz bank</h3>
            {quizzes.map((q) => {
              const attempts = listAttempts(user, q.id);
              return (
                <div key={q.id} className="rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 py-2.5">
                  <div className="font-semibold text-[13px]">{q.title}</div>
                  <div className="text-[11px] text-[var(--muted)]">
                    {q.status} · {q.questions.length} Q · {q.timeLimitMin} min · {attempts.length} attempts
                  </div>
                  {has('classroom:manage') && (
                    <div className="flex flex-wrap gap-2 mt-2">
                      <button type="button" className="text-[11px] underline" style={{ color: 'var(--faculty-accent-text)' }} onClick={() => loadQuiz(q)}>
                        Edit
                      </button>
                      {q.status === 'draft' && (
                        <button type="button" className="text-[11px] underline" style={{ color: 'var(--faculty-accent-text)' }} onClick={() => setQuizStatus(q, 'published')}>
                          Publish
                        </button>
                      )}
                      {q.status === 'published' && (
                        <button type="button" className="text-[11px] underline" style={{ color: 'var(--faculty-accent-text)' }} onClick={() => setQuizStatus(q, 'closed')}>
                          Close
                        </button>
                      )}
                      {q.status === 'closed' && (
                        <button type="button" className="text-[11px] underline" style={{ color: 'var(--faculty-accent-text)' }} onClick={() => setQuizStatus(q, 'published')}>
                          Reopen
                        </button>
                      )}
                      <button
                        type="button"
                        className="text-[11px] underline text-[var(--bad-text)]"
                        onClick={() => {
                          deleteQuiz(user, q.id);
                          if (editingQuizId === q.id) resetQuizForm();
                          setTick((t) => t + 1);
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  )}
                  {attempts.slice(0, 5).map((a) => (
                    <div key={a.id} className="text-[11px] text-[var(--muted)] mt-1">
                      {a.studentName}: {a.score}% {a.passed ? 'PASS' : 'FAIL'}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'grade' && (
        <div className="space-y-3">
          {!has('classroom:grade') && <p className="text-[12px] text-[var(--bad-text)]">ACL denied: classroom:grade</p>}
          <Field label="Assignment">
            <select
              value={gradeAsgId}
              onChange={(e) => {
                setGradeAsgId(e.target.value);
                setGradeSubId('');
              }}
            >
              <option value="">Choose assignment…</option>
              {assignments.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Submission">
            <select value={gradeSubId} onChange={(e) => setGradeSubId(e.target.value)}>
              <option value="">Choose student submission…</option>
              {submissions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.studentName} · {s.score != null ? `graded ${s.score}` : 'ungraded'}
                </option>
              ))}
            </select>
          </Field>
          {gradeSubId && (
            <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3 text-[13px] whitespace-pre-wrap">
              {submissions.find((s) => s.id === gradeSubId)?.body}
            </div>
          )}
          <div className="grid sm:grid-cols-2 gap-2">
            <Field label="Score">
              <input className={inputCls()} value={gradeScore} onChange={(e) => setGradeScore(e.target.value)} />
            </Field>
            <Field label="Feedback">
              <input className={inputCls()} value={gradeFeedback} onChange={(e) => setGradeFeedback(e.target.value)} />
            </Field>
          </div>
          <button type="button" disabled={!has('classroom:grade')} onClick={applyGrade} className="btn-faculty px-4 py-2.5 text-[13px] disabled:opacity-40">
            Save grade
          </button>
        </div>
      )}
    </section>
  );
}

export type AssignmentStatus = 'draft' | 'published' | 'closed';
export type QuizStatus = 'draft' | 'published' | 'closed';

export type Assignment = {
  id: string;
  title: string;
  instructions: string;
  dueAt: string;
  maxScore: number;
  status: AssignmentStatus;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
};

export type AssignmentSubmission = {
  id: string;
  assignmentId: string;
  studentId: string;
  studentName: string;
  body: string;
  submittedAt: string;
  score: number | null;
  feedback: string;
  gradedAt: string | null;
  gradedBy: string | null;
};

export type QuizQuestion = {
  id: string;
  prompt: string;
  choices: string[];
  /**
   * Digest of the correct choice index — plaintext answers are never stored
   * so students can't read keys out of localStorage.
   */
  answerHash?: string;
  /** @deprecated Legacy field — migrated to answerHash on load/save. */
  correctIndex?: number;
};

export type Quiz = {
  id: string;
  title: string;
  description: string;
  timeLimitMin: number;
  passScore: number;
  status: QuizStatus;
  questions: QuizQuestion[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
};

export type QuizAttempt = {
  id: string;
  quizId: string;
  studentId: string;
  studentName: string;
  answers: number[];
  score: number;
  maxScore: number;
  passed: boolean;
  submittedAt: string;
};

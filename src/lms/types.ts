export type LibraryCategory =
  | 'fundamentals'
  | 'rf-chain'
  | 'commissioning'
  | 'noc-ops'
  | 'platforms'
  | 'field-safety';

export type LibraryResource = {
  id: string;
  title: string;
  summary: string;
  category: LibraryCategory;
  tags: string[];
  body: string;
  readingMin: number;
  author: string;
  publishedAt: string;
  status: 'draft' | 'published';
};

export type DiscussionThread = {
  id: string;
  title: string;
  body: string;
  authorId: string;
  authorName: string;
  authorRole: 'student' | 'faculty';
  tags: string[];
  /** Enterprise forum channel */
  channel: string;
  pinned: boolean;
  resolved: boolean;
  createdAt: string;
  updatedAt: string;
};

export type DiscussionReply = {
  id: string;
  threadId: string;
  body: string;
  authorId: string;
  authorName: string;
  authorRole: 'student' | 'faculty';
  createdAt: string;
};

export type LectureChapter = {
  id: string;
  title: string;
  startSec: number;
  summary: string;
};

export type VideoLecture = {
  id: string;
  title: string;
  description: string;
  durationMin: number;
  level: 'intro' | 'intermediate' | 'field';
  /** Optional YouTube embed id (public educational content). */
  youtubeId: string | null;
  transcript: string;
  chapters: LectureChapter[];
  tags: string[];
  publishedAt: string;
  status: 'draft' | 'published';
  createdBy: string;
};

export type LiveSessionStatus = 'scheduled' | 'live' | 'ended';

export type LiveSession = {
  id: string;
  title: string;
  agenda: string;
  hostId: string;
  hostName: string;
  startsAt: string;
  status: LiveSessionStatus;
  createdAt: string;
  endedAt: string | null;
};

export type LiveChatMessage = {
  id: string;
  sessionId: string;
  authorId: string;
  authorName: string;
  authorRole: 'student' | 'faculty';
  body: string;
  raisedHand?: boolean;
  createdAt: string;
};

export type LivePresence = {
  sessionId: string;
  userId: string;
  displayName: string;
  role: 'student' | 'faculty';
  lastSeen: number;
};

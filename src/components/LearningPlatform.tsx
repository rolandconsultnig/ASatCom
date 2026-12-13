import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { FORUM_CHANNELS, type ForumChannelId } from '../lms/enterprise';
import {
  LIBRARY_CATEGORY_LABEL,
  createLiveSession,
  createThread,
  getBookmarks,
  getCompletedLectures,
  getLibraryItem,
  getReadResources,
  heartbeatPresence,
  listLectures,
  listLibrary,
  listLiveChat,
  listLiveSessions,
  listPresence,
  listReplies,
  listThreads,
  markLectureComplete,
  markResourceRead,
  postLiveChat,
  publishLecture,
  publishLibraryItem,
  replyToThread,
  setLiveStatus,
  toggleBookmark,
  togglePinThread,
  toggleResolveThread,
} from '../lms/store';
import type { LibraryCategory, LiveSession, VideoLecture } from '../lms/types';
import { inputCls } from '../sim/helpers';
import { EntStatus, PortalModuleHeader } from './PortalChrome';
import { Field } from './Field';

export type LmsTab = 'library' | 'discussion' | 'lectures';

function fmtWhen(iso: string) {
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

export function LearningPlatform({ initialTab = 'library' }: { initialTab?: LmsTab }) {
  const { user, has } = useAuth();
  const [tab, setTab] = useState<LmsTab>(initialTab);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  if (!user) return null;
  if (!has('lms:view')) {
    return <div className="card p-4 text-[13px] text-[var(--bad-text)]">ACL denied: lms:view</div>;
  }

  const refresh = () => setTick((t) => t + 1);
  const moduleId = tab === 'discussion' ? 'discussion' : tab === 'lectures' ? 'lectures' : 'library';

  return (
    <section className="lms-shell card overflow-hidden">
      <div className="p-4 pb-2">
        <PortalModuleHeader moduleId={moduleId} />
      </div>
      <div className="lms-shell__tabs" role="tablist" aria-label="Learning studio modules">
        {(
          [
            ['library', 'KB-01 · Knowledge Base'],
            ['discussion', 'FRM-02 · Cohort Forum'],
            ['lectures', 'LS-03 · Learning Studio'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={`lms-shell__tab ${tab === id ? 'is-active' : ''}`}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="p-4">
        {tab === 'library' && <LibraryPanel canManage={has('lms:manage')} revision={tick} onChange={refresh} />}
        {tab === 'discussion' && (
          <DiscussionPanel canPost={has('lms:post')} canManage={has('lms:manage')} revision={tick} onChange={refresh} />
        )}
        {tab === 'lectures' && (
          <LecturesPanel canPost={has('lms:post')} canManage={has('lms:manage')} revision={tick} onChange={refresh} />
        )}
      </div>
    </section>
  );
}

function LibraryPanel({
  canManage,
  revision,
  onChange,
}: {
  canManage: boolean;
  revision: number;
  onChange: () => void;
}) {
  const { user } = useAuth();
  const [cat, setCat] = useState<'all' | LibraryCategory>('all');
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<'all' | 'unread' | 'bookmarked'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    title: '',
    summary: '',
    category: 'fundamentals' as LibraryCategory,
    tags: '',
    body: '',
    readingMin: 5,
  });

  const bookmarks = useMemo(() => (user ? getBookmarks(user) : []), [user, revision]);
  const readSet = useMemo(() => new Set(user ? getReadResources(user) : []), [user, revision]);

  const items = useMemo(() => {
    let list = listLibrary(user);
    if (cat !== 'all') list = list.filter((i) => i.category === cat);
    if (filter === 'bookmarked') list = list.filter((i) => bookmarks.includes(i.id));
    if (filter === 'unread') list = list.filter((i) => !readSet.has(i.id));
    if (q.trim()) {
      const s = q.trim().toLowerCase();
      list = list.filter(
        (i) =>
          i.title.toLowerCase().includes(s) ||
          i.summary.toLowerCase().includes(s) ||
          i.tags.some((t) => t.toLowerCase().includes(s)) ||
          i.id.toLowerCase().includes(s),
      );
    }
    return list;
  }, [cat, q, canManage, filter, bookmarks, readSet]);

  const selected = selectedId ? getLibraryItem(user, selectedId) : null;
  const related = selected
    ? listLibrary().filter((i) => i.id !== selected.id && (i.category === selected.category || i.tags.some((t) => selected.tags.includes(t)))).slice(0, 3)
    : [];

  const publish = () => {
    if (!user || !canManage || !form.title.trim() || !form.body.trim()) return;
    const item = publishLibraryItem(user, {
      title: form.title,
      summary: form.summary || form.title,
      category: form.category,
      tags: form.tags.split(',').map((t) => t.trim()).filter(Boolean),
      body: form.body,
      readingMin: form.readingMin,
    });
    setForm({ title: '', summary: '', category: 'fundamentals', tags: '', body: '', readingMin: 5 });
    setShowAdd(false);
    setSelectedId(item.id);
    onChange();
  };

  const openArticle = (id: string) => {
    setSelectedId(id);
    if (user) {
      markResourceRead(user, id);
      onChange();
    }
  };

  return (
    <div className="lms-split">
      <div className="space-y-3">
        <div className="ent-toolbar">
          <input className={`${inputCls()} !min-w-[160px] flex-1`} placeholder="Search ID, title, tag…" value={q} onChange={(e) => setQ(e.target.value)} />
          <select value={cat} onChange={(e) => setCat(e.target.value as typeof cat)}>
            <option value="all">All taxonomies</option>
            {(Object.keys(LIBRARY_CATEGORY_LABEL) as LibraryCategory[]).map((c) => (
              <option key={c} value={c}>{LIBRARY_CATEGORY_LABEL[c]}</option>
            ))}
          </select>
          <select value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}>
            <option value="all">All docs</option>
            <option value="unread">Unread</option>
            <option value="bookmarked">Bookmarked</option>
          </select>
          {canManage && (
            <button type="button" className="lms-btn" onClick={() => setShowAdd((v) => !v)}>
              {showAdd ? 'Cancel' : 'Publish article'}
            </button>
          )}
        </div>
        <div className="text-[11px] text-[var(--muted2)] mono">
          Catalog {listLibrary().length} · Read {readSet.size} · Bookmarks {bookmarks.length} · Showing {items.length}
        </div>
        {showAdd && canManage && (
          <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3 space-y-2">
            <Field label="Controlled title"><input className={inputCls()} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
            <Field label="Executive summary"><input className={inputCls()} value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} /></Field>
            <div className="grid sm:grid-cols-2 gap-2">
              <Field label="Taxonomy">
                <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as LibraryCategory })}>
                  {(Object.keys(LIBRARY_CATEGORY_LABEL) as LibraryCategory[]).map((c) => (
                    <option key={c} value={c}>{LIBRARY_CATEGORY_LABEL[c]}</option>
                  ))}
                </select>
              </Field>
              <Field label="SLA reading (min)">
                <input type="number" min={1} className={inputCls()} value={form.readingMin} onChange={(e) => setForm({ ...form, readingMin: Number(e.target.value) || 5 })} />
              </Field>
            </div>
            <Field label="Tags"><input className={inputCls()} value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} /></Field>
            <Field label="Body (SOP / tech note)"><textarea className={inputCls()} rows={5} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} /></Field>
            <button type="button" className="lms-btn lms-btn--primary" onClick={publish}>Release to Knowledge Base</button>
          </div>
        )}
        <div className="space-y-2 max-h-[520px] overflow-y-auto">
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => openArticle(item.id)}
              className={`w-full text-left rounded-xl border px-3 py-3 ${
                selectedId === item.id ? 'border-[var(--accent)] bg-[var(--accent-dim)]' : 'border-[var(--line)] bg-[var(--surface)]'
              }`}
            >
              <div className="flex flex-wrap justify-between gap-2">
                <span className="mono text-[10px] text-[var(--muted2)]">{item.id}</span>
                <div className="flex gap-1">
                  {readSet.has(item.id) ? <EntStatus label="READ" tone="ok" /> : <EntStatus label="UNREAD" tone="warn" />}
                  {bookmarks.includes(item.id) && <EntStatus label="★" tone="live" />}
                </div>
              </div>
              <div className="font-semibold text-[13px] mt-1">{item.title}</div>
              <p className="text-[11px] text-[var(--muted)] mt-1 line-clamp-2">{item.summary}</p>
              <div className="mt-2 flex flex-wrap gap-1">
                <span className="lms-chip">{LIBRARY_CATEGORY_LABEL[item.category]}</span>
                <span className="lms-chip lms-chip--muted">{item.readingMin} min</span>
              </div>
            </button>
          ))}
          {items.length === 0 && <p className="text-[13px] text-[var(--muted)]">No controlled documents match this filter.</p>}
        </div>
      </div>
      <div className="lms-reader space-y-3">
        {selected && user ? (
          <>
            <div className="flex flex-wrap justify-between gap-2">
              <div className="mono text-[11px] text-[var(--muted2)]">{selected.id} · rev published {fmtWhen(selected.publishedAt)}</div>
              <button
                type="button"
                className="lms-btn"
                onClick={() => {
                  toggleBookmark(user, selected.id);
                  onChange();
                }}
              >
                {bookmarks.includes(selected.id) ? 'Remove bookmark' : 'Bookmark for field'}
              </button>
            </div>
            <h3 className="font-bold text-[20px]">{selected.title}</h3>
            <p className="text-[12px] text-[var(--muted)]">
              Owner {selected.author} · Taxonomy {LIBRARY_CATEGORY_LABEL[selected.category]} · {selected.readingMin} min SLA
            </p>
            <p className="text-[13px] leading-relaxed whitespace-pre-wrap">{selected.body}</p>
            {related.length > 0 && (
              <div className="border-t border-[var(--line)] pt-3">
                <div className="text-[11px] font-bold uppercase tracking-wide text-[var(--muted2)]">Related controlled docs</div>
                <div className="mt-2 space-y-1">
                  {related.map((r) => (
                    <button key={r.id} type="button" className="block text-left text-[12px] underline text-[var(--accent-text)]" onClick={() => openArticle(r.id)}>
                      {r.id} — {r.title}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="h-full grid place-items-center text-[13px] text-[var(--muted)] p-6 text-center">
            Open a Knowledge Base article. Reading auto-logs to your learning record for readiness scoring.
          </div>
        )}
      </div>
    </div>
  );
}

function DiscussionPanel({
  canPost,
  canManage,
  revision,
  onChange,
}: {
  canPost: boolean;
  canManage: boolean;
  revision: number;
  onChange: () => void;
}) {
  const { user } = useAuth();
  const [channel, setChannel] = useState<ForumChannelId | 'all'>('all');
  const [showOpenOnly, setShowOpenOnly] = useState(false);
  const threads = useMemo(() => {
    let list = listThreads();
    if (channel !== 'all') list = list.filter((t) => t.channel === channel);
    if (showOpenOnly) list = list.filter((t) => !t.resolved);
    return list;
  }, [revision, channel, showOpenOnly]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reply, setReply] = useState('');
  const [composer, setComposer] = useState({ title: '', body: '', tags: '', channel: 'pointing' as ForumChannelId });
  const [showNew, setShowNew] = useState(false);

  const selected = threads.find((t) => t.id === selectedId) ?? threads[0] ?? null;
  const activeThreadId = selected?.id ?? null;
  const replies = useMemo(() => (activeThreadId ? listReplies(activeThreadId) : []), [activeThreadId, revision]);

  const postThread = () => {
    if (!user || !canPost || !composer.title.trim() || !composer.body.trim()) return;
    const thr = createThread(user, {
      title: composer.title,
      body: composer.body,
      tags: composer.tags.split(',').map((t) => t.trim()).filter(Boolean),
      channel: composer.channel,
    });
    setComposer({ title: '', body: '', tags: '', channel: 'pointing' });
    setShowNew(false);
    setSelectedId(thr.id);
    onChange();
  };

  const sendReply = () => {
    if (!user || !canPost || !selected || !reply.trim()) return;
    replyToThread(user, {
      threadId: selected.id,
      body: reply,
    });
    setReply('');
    onChange();
  };

  return (
    <div className="space-y-3">
      <div className="ent-toolbar">
        <select value={channel} onChange={(e) => setChannel(e.target.value as typeof channel)}>
          <option value="all">All channels</option>
          {FORUM_CHANNELS.map((c) => (
            <option key={c.id} value={c.id}>{c.label}</option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-[12px] font-semibold">
          <input type="checkbox" checked={showOpenOnly} onChange={(e) => setShowOpenOnly(e.target.checked)} />
          Open only
        </label>
        {canPost && (
          <button type="button" className="lms-btn" onClick={() => setShowNew((v) => !v)}>
            {showNew ? 'Cancel' : 'Open ticket thread'}
          </button>
        )}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {FORUM_CHANNELS.map((c) => (
          <button
            key={c.id}
            type="button"
            className={`lms-chip ${channel === c.id ? '' : 'lms-chip--muted'}`}
            onClick={() => setChannel(c.id)}
            title={c.desc}
          >
            #{c.label}
          </button>
        ))}
      </div>
      {showNew && canPost && (
        <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3 space-y-2">
          <Field label="Channel">
            <select value={composer.channel} onChange={(e) => setComposer({ ...composer, channel: e.target.value as ForumChannelId })}>
              {FORUM_CHANNELS.map((c) => (
                <option key={c.id} value={c.id}>{c.label} — {c.desc}</option>
              ))}
            </select>
          </Field>
          <Field label="Subject"><input className={inputCls()} value={composer.title} onChange={(e) => setComposer({ ...composer, title: e.target.value })} /></Field>
          <Field label="Problem statement (site · sat · Az/El · meter)"><textarea className={inputCls()} rows={3} value={composer.body} onChange={(e) => setComposer({ ...composer, body: e.target.value })} /></Field>
          <Field label="Tags"><input className={inputCls()} value={composer.tags} onChange={(e) => setComposer({ ...composer, tags: e.target.value })} /></Field>
          <button type="button" className="lms-btn lms-btn--primary" onClick={postThread}>Submit to forum</button>
        </div>
      )}
      <div className="lms-split">
        <div className="space-y-2 max-h-[520px] overflow-y-auto">
          {threads.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSelectedId(t.id)}
              className={`w-full text-left rounded-xl border px-3 py-3 ${
                activeThreadId === t.id ? 'border-[var(--accent)] bg-[var(--accent-dim)]' : 'border-[var(--line)] bg-[var(--surface)]'
              }`}
            >
              <div className="flex flex-wrap gap-1 mb-1">
                {t.pinned && <EntStatus label="PINNED" tone="live" />}
                {t.resolved ? <EntStatus label="RESOLVED" tone="ok" /> : <EntStatus label="OPEN" tone="warn" />}
                <span className="lms-chip lms-chip--muted">#{t.channel}</span>
              </div>
              <div className="font-semibold text-[13px]">{t.title}</div>
              <p className="text-[11px] text-[var(--muted)] mt-1">{t.authorName} · {fmtWhen(t.updatedAt)}</p>
            </button>
          ))}
        </div>
        <div className="lms-reader space-y-3">
          {selected ? (
            <>
              <div className="flex flex-wrap justify-between gap-2">
                <div>
                  <div className="mono text-[11px] text-[var(--muted2)]">{selected.id} · #{selected.channel}</div>
                  <h3 className="font-bold text-[18px] mt-1">{selected.title}</h3>
                  <p className="text-[12px] text-[var(--muted)] mt-1">
                    {selected.authorName} ({selected.authorRole}) · {fmtWhen(selected.createdAt)}
                  </p>
                </div>
                {canManage && user && (
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className="lms-btn" onClick={() => { togglePinThread(user, selected.id); onChange(); }}>
                      {selected.pinned ? 'Unpin' : 'Pin'}
                    </button>
                    <button type="button" className="lms-btn lms-btn--primary" onClick={() => { toggleResolveThread(user, selected.id); onChange(); }}>
                      {selected.resolved ? 'Reopen' : 'Mark resolved'}
                    </button>
                  </div>
                )}
              </div>
              <p className="text-[13px] leading-relaxed whitespace-pre-wrap">{selected.body}</p>
              <div className="border-t border-[var(--line)] pt-3 space-y-3">
                <h4 className="font-semibold text-[13px]">Thread activity ({replies.length})</h4>
                {replies.map((r) => (
                  <div key={r.id} className="rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2">
                    <div className="text-[11px] text-[var(--muted)]">{r.authorName} · {r.authorRole} · {fmtWhen(r.createdAt)}</div>
                    <p className="text-[13px] mt-1 whitespace-pre-wrap">{r.body}</p>
                  </div>
                ))}
                {canPost ? (
                  <div className="space-y-2">
                    <textarea className={inputCls()} rows={3} value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Reply with evidence (readings, screenshots notes)…" />
                    <button type="button" className="lms-btn lms-btn--primary" onClick={sendReply}>Post reply</button>
                  </div>
                ) : (
                  <p className="text-[12px] text-[var(--bad-text)]">ACL denied: lms:post</p>
                )}
              </div>
            </>
          ) : (
            <p className="text-[13px] text-[var(--muted)]">No threads in this channel.</p>
          )}
        </div>
      </div>
    </div>
  );
}

function LecturesPanel({
  canPost,
  canManage,
  revision,
  onChange,
}: {
  canPost: boolean;
  canManage: boolean;
  revision: number;
  onChange: () => void;
}) {
  const [sub, setSub] = useState<'video' | 'live'>('video');
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <button type="button" className={`lms-btn ${sub === 'video' ? 'lms-btn--primary' : ''}`} onClick={() => setSub('video')}>
          On-demand packages
        </button>
        <button type="button" className={`lms-btn ${sub === 'live' ? 'lms-btn--primary' : ''}`} onClick={() => setSub('live')}>
          Supervised live classroom
        </button>
      </div>
      {sub === 'video' ? (
        <VideoLectures canManage={canManage} revision={revision} onChange={onChange} />
      ) : (
        <LiveClassroom canPost={canPost} canManage={canManage} revision={revision} onChange={onChange} />
      )}
    </div>
  );
}

function VideoLectures({
  canManage,
  revision,
  onChange,
}: {
  canManage: boolean;
  revision: number;
  onChange: () => void;
}) {
  const { user } = useAuth();
  const lectures = useMemo(() => listLectures(user), [canManage, revision]);
  const done = useMemo(() => new Set(user ? getCompletedLectures(user) : []), [user, revision]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    title: '',
    description: '',
    durationMin: 15,
    level: 'intro' as VideoLecture['level'],
    youtubeId: '',
    transcript: '',
    tags: '',
  });

  const active = lectures.find((l) => l.id === activeId) ?? lectures[0] ?? null;

  const publish = () => {
    if (!user || !canManage || !form.title.trim()) return;
    const lec = publishLecture(user, {
      title: form.title,
      description: form.description,
      durationMin: form.durationMin,
      level: form.level,
      youtubeId: form.youtubeId.trim() || null,
      transcript: form.transcript || form.description,
      tags: form.tags.split(',').map((t) => t.trim()).filter(Boolean),
    });
    setShowAdd(false);
    setActiveId(lec.id);
    setForm({ title: '', description: '', durationMin: 15, level: 'intro', youtubeId: '', transcript: '', tags: '' });
    onChange();
  };

  return (
    <div className="lms-split">
      <div className="space-y-3">
        <div className="flex flex-wrap justify-between gap-2 items-center">
          <div className="text-[11px] mono text-[var(--muted2)]">
            Packages {lectures.length} · Completed {done.size}/{lectures.length}
          </div>
          {canManage && (
            <button type="button" className="lms-btn" onClick={() => setShowAdd((v) => !v)}>
              {showAdd ? 'Cancel' : 'Publish package'}
            </button>
          )}
        </div>
        {showAdd && canManage && (
          <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3 space-y-2">
            <Field label="Package title"><input className={inputCls()} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
            <Field label="Learning outcomes"><textarea className={inputCls()} rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
            <div className="grid sm:grid-cols-2 gap-2">
              <Field label="Duration (min)">
                <input type="number" className={inputCls()} value={form.durationMin} onChange={(e) => setForm({ ...form, durationMin: Number(e.target.value) || 15 })} />
              </Field>
              <Field label="Competency level">
                <select value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value as VideoLecture['level'] })}>
                  <option value="intro">Intro</option>
                  <option value="intermediate">Intermediate</option>
                  <option value="field">Field</option>
                </select>
              </Field>
            </div>
            <Field label="YouTube video ID (optional)"><input className={inputCls()} value={form.youtubeId} onChange={(e) => setForm({ ...form, youtubeId: e.target.value })} /></Field>
            <Field label="Transcript / instructor notes"><textarea className={inputCls()} rows={3} value={form.transcript} onChange={(e) => setForm({ ...form, transcript: e.target.value })} /></Field>
            <button type="button" className="lms-btn lms-btn--primary" onClick={publish}>Publish to Learning Studio</button>
          </div>
        )}
        <div className="space-y-2 max-h-[480px] overflow-y-auto">
          {lectures.map((lec) => (
            <button
              key={lec.id}
              type="button"
              onClick={() => setActiveId(lec.id)}
              className={`w-full text-left rounded-xl border px-3 py-3 ${
                (active?.id ?? null) === lec.id ? 'border-[var(--accent)] bg-[var(--accent-dim)]' : 'border-[var(--line)] bg-[var(--surface)]'
              }`}
            >
              <div className="flex flex-wrap justify-between gap-2">
                <span className="mono text-[10px] text-[var(--muted2)]">{lec.id}</span>
                {done.has(lec.id) ? <EntStatus label="COMPLETE" tone="ok" /> : <EntStatus label="ASSIGNED" tone="warn" />}
              </div>
              <div className="font-semibold text-[13px] mt-1">{lec.title}</div>
              <div className="text-[11px] text-[var(--muted)] mt-1">{lec.durationMin} min · {lec.level}</div>
            </button>
          ))}
        </div>
      </div>
      <div className="lms-reader space-y-3">
        {active && user ? (
          <>
            <div className="flex flex-wrap justify-between gap-2">
              <h3 className="font-bold text-[18px]">{active.title}</h3>
              <button
                type="button"
                className="lms-btn lms-btn--primary"
                disabled={done.has(active.id)}
                onClick={() => {
                  markLectureComplete(user, active.id);
                  onChange();
                }}
              >
                {done.has(active.id) ? 'Logged complete' : 'Mark complete'}
              </button>
            </div>
            <p className="text-[13px] text-[var(--muted)]">{active.description}</p>
            {active.youtubeId ? (
              <div className="lms-video">
                <iframe
                  title={active.title}
                  src={`https://www.youtube-nocookie.com/embed/${active.youtubeId}`}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>
            ) : (
              <div className="lms-theater">
                <div className="lms-theater__stage">
                  <div className="lms-theater__pulse" />
                  <div className="lms-theater__label">Instructor package · transcript delivery</div>
                  <div className="mono text-[12px] opacity-80">{active.durationMin}:00 runtime</div>
                </div>
              </div>
            )}
            <div>
              <h4 className="font-semibold text-[13px]">Chapter map</h4>
              <ul className="mt-2 space-y-1.5">
                {active.chapters.map((ch) => (
                  <li key={ch.id} className="text-[12px] text-[var(--muted)]">
                    <span className="mono text-[var(--accent-text)]">
                      {Math.floor(ch.startSec / 60)}:{String(ch.startSec % 60).padStart(2, '0')}
                    </span>
                    {' — '}
                    <strong className="text-[var(--text)]">{ch.title}</strong>: {ch.summary}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h4 className="font-semibold text-[13px]">Transcript / study notes</h4>
              <p className="text-[13px] mt-2 leading-relaxed whitespace-pre-wrap">{active.transcript}</p>
            </div>
          </>
        ) : (
          <p className="text-[13px] text-[var(--muted)]">Select a lecture package.</p>
        )}
      </div>
    </div>
  );
}

function LiveClassroom({
  canPost,
  canManage,
  revision,
  onChange,
}: {
  canPost: boolean;
  canManage: boolean;
  revision: number;
  onChange: () => void;
}) {
  const { user } = useAuth();
  const sessions = useMemo(() => listLiveSessions(), [revision]);
  const [joinedId, setJoinedId] = useState<string | null>(null);
  const [chat, setChat] = useState('');
  const [tick, setTick] = useState(0);
  const [showSchedule, setShowSchedule] = useState(false);
  const [sched, setSched] = useState({ title: '', agenda: '', startsAt: '' });

  const live = sessions.find((s) => s.status === 'live') ?? null;
  const activeId = joinedId || live?.id || sessions[0]?.id || null;
  const active = sessions.find((s) => s.id === activeId) ?? null;
  const messages = active ? listLiveChat(active.id) : [];
  const presence = active ? listPresence(active.id) : [];

  useEffect(() => {
    if (!user || !active || active.status !== 'live') return;
    heartbeatPresence(user, active.id);
    const id = window.setInterval(() => {
      heartbeatPresence(user, active.id);
      setTick((t) => t + 1);
    }, 5000);
    return () => window.clearInterval(id);
  }, [user, active?.id, active?.status]);

  useEffect(() => {
    void tick;
  }, [tick]);

  const goLive = (session: LiveSession) => {
    if (!canManage || !user) return;
    setLiveStatus(user, session.id, 'live');
    setJoinedId(session.id);
    onChange();
  };

  const endLive = (session: LiveSession) => {
    if (!canManage || !user) return;
    setLiveStatus(user, session.id, 'ended');
    onChange();
  };

  const send = (raisedHand = false) => {
    if (!user || !canPost || !active) return;
    if (active.status !== 'live') return;
    const body = raisedHand ? '✋ Raised hand — request floor' : chat.trim();
    if (!body) return;
    try {
      postLiveChat(user, {
        sessionId: active.id,
        body,
        raisedHand,
      });
    } catch {
      return;
    }
    setChat('');
    setTick((t) => t + 1);
  };

  const schedule = () => {
    if (!user || !canManage || !sched.title.trim() || !sched.startsAt) return;
    const s = createLiveSession(user, {
      title: sched.title,
      agenda: sched.agenda,
      startsAt: new Date(sched.startsAt).toISOString(),
    });
    setSched({ title: '', agenda: '', startsAt: '' });
    setShowSchedule(false);
    setJoinedId(s.id);
    onChange();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap justify-between gap-2 items-center">
        <div className="text-[12px] text-[var(--muted)]">
          Supervised sessions with attendance heartbeat, chat audit trail, and single on-air room.
        </div>
        {canManage && (
          <button type="button" className="lms-btn" onClick={() => setShowSchedule((v) => !v)}>
            {showSchedule ? 'Cancel' : 'Schedule session'}
          </button>
        )}
      </div>

      {showSchedule && canManage && (
        <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3 grid sm:grid-cols-2 gap-2">
          <Field label="Session title"><input className={inputCls()} value={sched.title} onChange={(e) => setSched({ ...sched, title: e.target.value })} /></Field>
          <Field label="Start (local)">
            <input type="datetime-local" className={inputCls()} value={sched.startsAt} onChange={(e) => setSched({ ...sched, startsAt: e.target.value })} />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Agenda / outcomes"><textarea className={inputCls()} rows={2} value={sched.agenda} onChange={(e) => setSched({ ...sched, agenda: e.target.value })} /></Field>
          </div>
          <button type="button" className="lms-btn lms-btn--primary" onClick={schedule}>Create controlled session</button>
        </div>
      )}

      <div className="grid lg:grid-cols-[280px_1fr] gap-3">
        <div className="space-y-2">
          {sessions.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setJoinedId(s.id)}
              className={`w-full text-left rounded-xl border px-3 py-3 ${
                activeId === s.id ? 'border-[var(--accent)] bg-[var(--accent-dim)]' : 'border-[var(--line)] bg-[var(--surface)]'
              }`}
            >
              <div className="flex flex-wrap gap-2 items-center">
                <span className={`lms-live-badge is-${s.status}`}>{s.status.toUpperCase()}</span>
                <span className="mono text-[10px] text-[var(--muted2)]">{s.id}</span>
              </div>
              <div className="font-semibold text-[13px] mt-1">{s.title}</div>
              <p className="text-[11px] text-[var(--muted)] mt-1">{s.hostName} · {fmtWhen(s.startsAt)}</p>
            </button>
          ))}
        </div>

        {active ? (
          <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] overflow-hidden">
            <div className="lms-live-stage">
              <div className="lms-live-stage__overlay">
                {active.status === 'live' ? (
                  <>
                    <span className="lms-live-badge is-live">ON AIR</span>
                    <div className="font-bold text-[18px] mt-2">{active.title}</div>
                    <div className="text-[12px] opacity-90 mt-1">
                      Host {active.hostName} · attendance {presence.length}
                    </div>
                  </>
                ) : active.status === 'scheduled' ? (
                  <>
                    <div className="font-bold text-[18px]">{active.title}</div>
                    <div className="text-[12px] mt-2 opacity-90">Scheduled {fmtWhen(active.startsAt)}</div>
                  </>
                ) : (
                  <>
                    <div className="font-bold text-[18px]">{active.title}</div>
                    <div className="text-[12px] mt-2 opacity-90">Closed {active.endedAt ? fmtWhen(active.endedAt) : ''}</div>
                  </>
                )}
              </div>
              {active.status === 'live' && <div className="lms-live-stage__bars" aria-hidden />}
            </div>
            <div className="p-3 space-y-3">
              <p className="text-[12px] text-[var(--muted)] whitespace-pre-wrap">{active.agenda}</p>
              <div className="flex flex-wrap gap-2">
                {canManage && active.status === 'scheduled' && (
                  <button type="button" className="lms-btn lms-btn--danger" onClick={() => goLive(active)}>Go live</button>
                )}
                {canManage && active.status === 'live' && (
                  <button type="button" className="lms-btn" onClick={() => endLive(active)}>End &amp; lock room</button>
                )}
              </div>
              {active.status === 'live' && (
                <>
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--muted2)]">Attendance roster</div>
                    <div className="flex flex-wrap gap-1.5 mt-1">
                      {presence.map((p) => (
                        <span key={p.userId} className="lms-chip">
                          {p.displayName}{p.role === 'faculty' ? ' · HOST' : ''}
                        </span>
                      ))}
                      {presence.length === 0 && <span className="text-[12px] text-[var(--muted)]">Heartbeat waiting…</span>}
                    </div>
                  </div>
                  <div className="lms-chat">
                    <div className="lms-chat__log">
                      {messages.map((m) => (
                        <div key={m.id} className={`lms-chat__msg ${m.raisedHand ? 'is-hand' : ''}`}>
                          <span className="mono text-[10px] text-[var(--muted2)]">{fmtWhen(m.createdAt)} · {m.authorName}</span>
                          <span>{m.body}</span>
                        </div>
                      ))}
                      {messages.length === 0 && <p className="text-[12px] text-[var(--muted)]">Chat audit empty — open the floor.</p>}
                    </div>
                    {canPost ? (
                      <div className="lms-chat__compose">
                        <input
                          className={inputCls()}
                          value={chat}
                          onChange={(e) => setChat(e.target.value)}
                          onKeyDown={(e) => { if (e.key === 'Enter') send(false); }}
                          placeholder="Live chat (stored in session audit)…"
                        />
                        <button type="button" className="lms-btn lms-btn--primary" onClick={() => send(false)}>Send</button>
                        <button type="button" className="lms-btn" onClick={() => send(true)}>Raise hand</button>
                      </div>
                    ) : (
                      <p className="text-[12px] text-[var(--bad-text)]">ACL denied: lms:post</p>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        ) : (
          <p className="text-[13px] text-[var(--muted)]">No sessions in the studio calendar.</p>
        )}
      </div>
    </div>
  );
}

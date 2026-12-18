"use client";

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { fieldVelocityGraph, type FieldVelocityGraph } from "@/data/field-velocity-links";
import { useStandaloneChartSettings } from "@/components/use-standalone-chart-settings";
import { COMMENT_REACTIONS, type ChartComment, type CommentOverview, type CommentPin, type CommentReaction, type CommentThread } from "@/lib/comments/contracts";
import { commentView, describeView, viewChange } from "@/lib/comments/view";
import { commentsBuildEnabled, deleteComment, editComment, loadCommentOverview, loadThread, postComment, reactToComment, signOutOfLabos, CommentsError } from "@/lib/comments-client";
import { navigatePerformance, setPerformanceFocusReturn } from "@/lib/field-velocity/navigation";
import { openLabosSignIn } from "@/lib/labos-sign-in-client";
import type { LabosEntry } from "@/lib/labos-sign-in/contracts";
import { LabosMark } from "./labos-mark";
import { LabosSignInCard } from "./labos-sign-in-card";

/** Sign-in inside the card (email code, Google, GitHub). `NEXT_PUBLIC_LABOS_SIGN_IN_IN_CARD=false` at build time brings back the LabOS window. */
const labosInCard = process.env.NEXT_PUBLIC_LABOS_SIGN_IN_IN_CARD !== "false";
import { CommentPins } from "./comment-pins";

/**
 * Chart comments (docs/chart-comments.md): a side panel in the chart pop-out, a slide-out drawer on the deep page.
 * Signed-out readers see who is talking and a LabOS gate; the server never sends them comment text.
 */
type Sort = "latest" | "reactions" | "oldest";
const REACTION_LABEL: Record<CommentReaction, [string, string]> = { agree: ["👍", "Agree"], question: ["💬", "Question"], love: ["❤️", "Love"] };
const PALETTE = ["#115ef7", "#7c5cff", "#0bab64", "#d97706", "#cb6285", "#0ea5a4", "#334155", "#e5484d"];
const colorFor = (name: string) => PALETTE[[...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % PALETTE.length];
const initial = (name: string) => (name.trim()[0] ?? "?").toUpperCase();
const SORT_KEY = "atlas-comment-sort";
const noSubscribe = () => () => {};

function ago(iso: string) {
  const seconds = (Date.now() - Date.parse(iso)) / 1000;
  if (seconds < 60) return "just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
const score = (c: ChartComment): number => COMMENT_REACTIONS.reduce((n, r) => n + c.reactions[r].count, 0) + c.replies.reduce((n, r) => n + 1 + score(r), 0);
const lastActivity = (c: ChartComment) => Math.max(Date.parse(c.createdAt), ...c.replies.map(r => Date.parse(r.createdAt)));
function sorted(comments: ChartComment[], sort: Sort) {
  const list = comments.slice();
  if (sort === "reactions") list.sort((a, b) => score(b) - score(a) || Date.parse(b.createdAt) - Date.parse(a.createdAt));
  else if (sort === "oldest") list.sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  else list.sort((a, b) => lastActivity(b) - lastActivity(a));
  return list;
}
function Avatar({ name, size }: { name: string; size?: "sm" | "lg" }) {
  return <span className={`atlas-comment-avatar${size ? ` is-${size}` : ""}`} style={{ background: colorFor(name) }} aria-hidden="true">{initial(name)}</span>;
}

const OverviewContext = createContext<{ overview: CommentOverview | null; refresh: () => void } | null>(null);

/** One cookie-free metadata read for the catalog, never a per-card thread fetch. */
export function ChartCommentsOverview({ children }: { children: ReactNode }) {
  const [overview, setOverview] = useState<CommentOverview | null>(null);
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision(value => value + 1), []);
  useEffect(() => {
    if (!commentsBuildEnabled()) return;
    const request = new AbortController();
    void loadCommentOverview(request.signal).then(value => {
      if (!value || request.signal.aborted) return;
      const active = document.activeElement;
      if (!value.enabled && active?.matches("[data-chart-comments-availability]")) {
        active.parentElement?.querySelector<HTMLElement>("button.pc-trigger, button[data-draft-popout-trigger]")?.focus({ preventScroll: true });
      }
      setOverview(value);
    });
    return () => request.abort();
  }, [revision]);
  return <OverviewContext.Provider value={useMemo(() => ({ overview, refresh }), [overview, refresh])}>{children}</OverviewContext.Provider>;
}

function CommentIcon() {
  return <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true"><path d="M2.5 3.5h11v7.5H7l-3 2.5V11H2.5z" /></svg>;
}

const commentsLabel = (title: string, count?: number) => count === undefined
  ? `Comments on ${title}` : `${count} ${count === 1 ? "comment" : "comments"} on ${title}`;

function CommentCount({ count }: { count?: number }) {
  return <span className="atlas-comments-count" aria-hidden="true">{count === undefined ? "—" : count > 999 ? "999+" : count}</span>;
}

export function ChartCommentsAvailability({ anchor }: { anchor: string }) {
  const context = useContext(OverviewContext);
  if (!context || !commentsBuildEnabled() || context.overview?.enabled === false) return null;
  const chart = fieldVelocityGraph(anchor);
  if (!chart) return null;
  const summary = context.overview?.enabled ? context.overview.charts[chart.slug] ?? { count: 0, people: [] } : undefined;
  const label = commentsLabel(chart.title, summary?.count);
  return <button type="button" className="atlas-comments-availability" data-chart-comments-availability={chart.slug}
    aria-label={label} title={label} aria-haspopup="dialog" onClick={event => {
      setPerformanceFocusReturn(event.currentTarget);
      navigatePerformance(anchor);
    }}>
    {!!summary?.people.length && <span className="atlas-comments-faces" aria-hidden="true">{summary.people.slice(0, 3).map(name => <Avatar key={name} name={name} size="sm" />)}</span>}
    <CommentIcon /><CommentCount count={summary?.count} />
  </button>;
}

/** Shared state for one chart's thread. */
function useThread(entry: FieldVelocityGraph, onDisabled?: () => void) {
  const [thread, setThread] = useState<CommentThread | null>();
  const pending = useRef<AbortController | null>(null);
  const reload = useCallback(async () => {
    pending.current?.abort();
    const request = pending.current = new AbortController();
    const value = await loadThread(entry.slug, request.signal);
    if (!request.signal.aborted) {
      if (value?.enabled === false) onDisabled?.();
      setThread(value);
    }
  }, [entry.slug, onDisabled]);
  const retry = () => { setThread(undefined); void reload(); };
  useEffect(() => {
    if (!commentsBuildEnabled()) return;
    void reload();
    return () => pending.current?.abort();
  }, [reload]);
  return { thread, reload, retry };
}

export function commentCount(thread: Extract<CommentThread, { enabled: true }>) {
  if (!thread.signedIn) return thread.teaser.count;
  return thread.comments.reduce((n, c) => n + 1 + c.replies.length, 0);
}

const enterToSend = (send: () => void) => (event: ReactKeyboardEvent<HTMLTextAreaElement>) => {
  event.stopPropagation();
  if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); send(); }
};
type Ctx = {
  canModerate: boolean;
  entry: FieldVelocityGraph; busy: boolean; hot: string | null; flash: string | null; editing: string | null; replying: string | null; currentView: string | null;
  setHot: (id: string | null) => void; setEditing: (id: string | null) => void; setReplying: (id: string | null) => void;
  run: (action: () => Promise<unknown>) => Promise<boolean>; applyView: (c: ChartComment) => void; pinNumber: (c: ChartComment) => number; chartRoot: () => HTMLElement | null;
};
function Inline({ initialValue, label, busy, onSave, onCancel }: { initialValue: string; label: string; busy: boolean; onSave: (v: string) => void; onCancel: () => void }) {
  const [value, setValue] = useState(initialValue);
  return <div className="atlas-comment-inline">
    <textarea autoFocus aria-label={label} placeholder={label} value={value} maxLength={2000} onChange={e => setValue(e.target.value)}
      onKeyDown={event => { if (event.key === "Escape") { event.stopPropagation(); event.preventDefault(); onCancel(); return; } enterToSend(() => { if (value.trim()) onSave(value.trim()); })(event); }} />
    <div className="atlas-comment-inline-row"><button type="button" onClick={onCancel}>Cancel</button><button type="button" className="is-primary" disabled={!value.trim() || busy} onClick={() => onSave(value.trim())}>Save</button></div>
  </div>;
}


function Comment({ c, isReply, ctx }: { c: ChartComment; isReply?: boolean; ctx: Ctx }): ReactNode {
const { entry, busy, hot, flash, editing, replying, setHot, setEditing, setReplying, run, applyView, pinNumber, chartRoot, currentView } = ctx;
  const n = !isReply && c.pin ? pinNumber(c) : 0;
  return <div className={`atlas-comment${hot === c.id ? " is-hot" : ""}${flash === c.id ? " is-flash" : ""}${!isReply && c.replies.length ? " has-replies" : ""}`} data-comment-id={c.id}
    onMouseEnter={() => n && setHot(c.id)} onMouseLeave={() => n && setHot(null)}>
    <Avatar name={c.author} size={isReply ? "sm" : undefined} />
    <div className="atlas-comment-main">
      <div className="atlas-comment-meta"><b>{c.author}</b><span>{ago(c.createdAt)}{c.edited ? " · edited" : ""}</span>
        {n > 0 && <button type="button" className="atlas-comment-pinref" title="Show on the chart" aria-label={`Pin ${n}: show on the chart`} onClick={() => { setHot(c.id); window.setTimeout(() => setHot(null), 1200); chartRoot()?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }}>{n}</button>}</div>
      {editing === c.id
        ? <Inline busy={busy} initialValue={c.body} label="Edit comment" onCancel={() => setEditing(null)} onSave={v => void run(() => editComment(c.id, v)).then(ok => ok && setEditing(null))} />
        : <p className="atlas-comment-body">{c.body}</p>}
      {c.view && editing !== c.id && <button type="button" className="atlas-comment-view" onClick={() => applyView(c)}>
        <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8 12.1 12.5 8 12.5 1.5 8 1.5 8z" /><circle cx="8" cy="8" r="2" /></svg>
        <span>View {c.mine ? "your" : `${c.author}’s`} chart</span><em>{describeView(entry, c.view)}</em></button>}
      <div className="atlas-comment-actions">
        {COMMENT_REACTIONS.map(r => <button key={r} type="button" className={`atlas-comment-react${c.reactions[r].mine ? " is-on" : ""}`} aria-pressed={c.reactions[r].mine}
          aria-label={`${REACTION_LABEL[r][1]}${c.reactions[r].count ? `, ${c.reactions[r].count}` : ""}`} disabled={busy} onClick={() => void run(() => reactToComment(c.id, r))}>
          <span aria-hidden="true">{REACTION_LABEL[r][0]}</span>{c.reactions[r].count > 0 && c.reactions[r].count}</button>)}
        {!isReply && <button type="button" className="atlas-comment-link" onClick={() => { setReplying(c.id); setEditing(null); }}>Reply</button>}
        <span className="atlas-comment-spacer" />
        {c.mine && <button type="button" className="atlas-comment-link" onClick={() => { setEditing(c.id); setReplying(null); }}>Edit</button>}
        {(c.mine || ctx.canModerate) && <button type="button" className="atlas-comment-link is-danger" onClick={() => {
          const action = c.mine ? "Delete" : "Remove";
          if (window.confirm(`${action} this comment${!isReply && c.replies.length ? " and its replies" : ""}?`)) void run(() => deleteComment(c.id));
        }}>{c.mine ? "Delete" : "Remove"}</button>}
      </div>
      {!isReply && (c.replies.length > 0 || replying === c.id) && <div className="atlas-comment-replies">
        {c.replies.map(r => <Comment key={r.id} c={r} isReply ctx={ctx} />)}
        {replying === c.id && <Inline busy={busy} initialValue="" label="Reply…" onCancel={() => setReplying(null)}
          onSave={v => void run(() => postComment({ chart: entry.slug, body: v, parentId: c.id, view: currentView })).then(ok => ok && setReplying(null))} />}
      </div>}
    </div>
  </div>;
}


function CommentsBody({ entry, thread, reload, chartRoot, onApplyView, onWantOpen }: {
  entry: FieldVelocityGraph; thread: Extract<CommentThread, { enabled: true }>; reload: () => Promise<void>;
  chartRoot: () => HTMLElement | null; onApplyView?: () => void; onWantOpen?: () => void;
}) {
  const { settings, update } = useStandaloneChartSettings(entry);
  const [sort, setSort] = useState<Sort>(() => { try { const v = window.localStorage.getItem(SORT_KEY); return v === "reactions" || v === "oldest" ? v : "latest"; } catch { return "latest"; } });
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState<CommentPin | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [replying, setReplying] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [hot, setHot] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [viewing, setViewing] = useState<ChartComment | null>(null);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const stopSignIn = useRef<(() => void) | null>(null);
  const refreshOverview = useContext(OverviewContext)?.refresh;
  useEffect(() => () => { stopSignIn.current?.(); }, []);

  const currentView = commentView(entry, settings);
  const comments = useMemo(() => thread.signedIn ? thread.comments : [], [thread]);
  const pinned = useMemo(() => comments.filter(c => c.pin).sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt)), [comments]);
  const pinNumber = (c: ChartComment) => pinned.indexOf(c) + 1;

  function signIn(entryMode: LabosEntry) {
    stopSignIn.current?.(); setError("");
    stopSignIn.current = openLabosSignIn(entryMode, () => { void loadThread(entry.slug).then(value => { if (value?.enabled && value.signedIn) { stopSignIn.current?.(); stopSignIn.current = null; void reload().then(() => textarea.current?.focus()); } }); });
    if (!stopSignIn.current) setError("Your browser blocked the LabOS window. Allow pop-ups for this site and try again.");
  }
  async function run(action: () => Promise<unknown>) {
    setBusy(true); setError("");
    try { await action(); refreshOverview?.(); await reload(); return true; }
    catch (cause) { setError(cause instanceof CommentsError ? cause.message : "Something went wrong. Try again."); if (cause instanceof CommentsError && cause.status === 401) await reload(); return false; }
    finally { setBusy(false); }
  }
  async function submit() {
    const body = draft.trim(); if (!body || busy) return;
    if (await run(() => postComment({ chart: entry.slug, body, pin: pending, view: currentView }))) { setDraft(""); setPending(null); }
  }
  function applyView(c: ChartComment) {
    update(viewChange(entry, c.view)); setViewing(c); onApplyView?.();
    chartRoot()?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
  function showComment(id: string) {
    const row = listRef.current?.querySelector<HTMLElement>(`[data-comment-id="${id}"]`);
    row?.scrollIntoView({ block: "center", behavior: "smooth" }); setFlash(id); window.setTimeout(() => setFlash(f => f === id ? null : f), 1600);
  }

  const ctx: Ctx = { canModerate: thread.signedIn && thread.canModerate, entry, busy, hot, flash, editing, replying, currentView, setHot, setEditing, setReplying, run, applyView, pinNumber, chartRoot };
  const pins = thread.signedIn ? <CommentPins root={chartRoot} pins={pinned.map(c => ({ id: c.id, pin: c.pin!, author: c.author, hot: hot === c.id }))}
    pending={pending} canPlace onPlace={pin => { setPending(pin); onWantOpen?.(); window.setTimeout(() => textarea.current?.focus({ preventScroll: true }), onWantOpen ? 320 : 0); }}
    onPinEnter={id => setHot(id)} onPinLeave={() => setHot(null)} onPinClick={id => { onWantOpen?.(); window.setTimeout(() => showComment(id), onWantOpen ? 320 : 0); }} /> : null;

  if (!thread.signedIn) {
    const { count, people } = thread.teaser;
    return <div className="atlas-comments-body" data-comments-signed-out>
      {error && <p className="atlas-comments-error" role="alert">{error}</p>}
      <div className="atlas-comments-gate" data-comments-gate>
        <div className="atlas-comments-gate-top"><span className="atlas-comments-gate-mark"><LabosMark size={28} /></span><div>
          <b>Join the conversation</b>
          <small>{people.length > 0 && <span className="atlas-comments-faces" aria-hidden="true">{people.map(p => <Avatar key={p} name={p} size="sm" />)}</span>}
            {count ? `${people.length} ${people.length === 1 ? "person is" : "people are"} discussing this chart` : "Be the first to comment on this chart"}</small>
        </div></div>
        <p>LabOS is the Protocol Labs network’s member platform. A free account lets you read discussions, pin notes to charts, and reply. Your name is shown with your comments.</p>
        {labosInCard
          ? <LabosSignInCard initial="signup" onSignedIn={() => { void reload().then(() => textarea.current?.focus()); }} />
          : <>
            <button type="button" className="atlas-comments-labos" data-comments-sign-up onClick={() => signIn("signup")}><LabosMark size={18} />Create a free account</button>
            <button type="button" className="atlas-comments-existing" data-comments-sign-in onClick={() => signIn("signin")}>Already have an account? <u>Sign in</u></button>
          </>}
      </div>
      {count > 0 && <div className="atlas-comments-veil" aria-hidden="true">{Array.from({ length: Math.min(count, 4) }, (_, i) => <div key={i} className="atlas-comments-veil-row"><span /><div><i /><i /><i /></div></div>)}</div>}
    </div>;
  }

  return <div className="atlas-comments-body" data-comments-signed-in>
    {pins}
    {viewing && <div className="atlas-comments-viewing" role="status"><Avatar name={viewing.author} size="sm" />
      <span>Showing {viewing.mine ? "your" : `${viewing.author}’s`} chart view</span><em>{describeView(entry, viewing.view)}</em>
      <button type="button" onClick={() => { update(viewChange(entry, null)); setViewing(null); }}>Reset view</button><button type="button" onClick={() => setViewing(null)} aria-label="Dismiss">×</button></div>}
    <form className="atlas-comments-compose" onSubmit={event => { event.preventDefault(); void submit(); }}>
      <Avatar name={thread.viewer} size="lg" />
      <div className="atlas-comments-field">
        <textarea ref={textarea} rows={3} maxLength={2000} placeholder="Add a comment…" aria-label="Add a comment" value={draft} readOnly={busy}
          onChange={e => setDraft(e.target.value)} onKeyDown={enterToSend(() => void submit())} />
        <p className="atlas-comments-hint">{pending
          ? <><span className="atlas-comments-chip">Pinned to a point on the chart</span><button type="button" onClick={() => setPending(null)}>Remove</button></>
          : <>Click the chart to pin your comment to a spot (optional).</>}</p>
        {currentView && <p className="atlas-comments-hint">Your current view ({describeView(entry, currentView)}) is saved with the comment.</p>}
        <p className="atlas-comments-hint">Enter to post · Shift+Enter for a new line · posting as <b>{thread.viewer}</b> · <button type="button" onClick={() => void signOutOfLabos().then(reload)}>Sign out</button></p>
      </div>
    </form>
    {error && <p className="atlas-comments-error" role="alert">{error}</p>}
    {comments.length > 1 && <div className="atlas-comments-sort" role="group" aria-label="Sort comments"><span>Sort by</span>
      {([["latest", "Latest"], ["reactions", "Most reactions"], ["oldest", "Oldest"]] as const).map(([key, label]) =>
        <button key={key} type="button" aria-pressed={sort === key} onClick={() => { setSort(key); try { window.localStorage.setItem(SORT_KEY, key); } catch { /* optional */ } }}>{label}</button>)}</div>}
    <div ref={listRef} className={`atlas-comments-list${comments.length > 1 ? "" : " is-unsorted"}`} aria-live="polite">
      {comments.length ? sorted(comments, sort).map(c => <Comment key={c.id} c={c} ctx={ctx} />) : <p className="atlas-comments-empty">No comments on this chart yet. Click the chart to pin the first one.</p>}
    </div>
  </div>;
}

function ThreadStatus({ thread, retry }: { thread: CommentThread | null | undefined; retry: () => void }) {
  if (thread === null) return <div className="atlas-comments-empty">
    <p role="status">Comments couldn’t load.</p>
    <button type="button" className="atlas-comment-link" onClick={retry}>Try again</button>
  </div>;
  return <p className="atlas-comments-empty" role="status">{thread?.enabled === false ? "Comments are turned off for this chart." : "Loading comments…"}</p>;
}

/** Build-enabled pop-outs reserve this column on the first render. Access still depends on the server. */
export function ChartCommentsPanel({ entry }: { entry: FieldVelocityGraph }) {
  const { thread, reload, retry } = useThread(entry);
  const anchor = useRef<HTMLElement>(null);
  const chartRoot = useCallback(() => anchor.current?.closest(".pc-modal-split")?.querySelector<HTMLElement>(":scope > .pc-detail") ?? null, []);
  if (thread && !thread.enabled) return null;
  return <aside ref={anchor} className="atlas-comments-panel" aria-label="Comments" data-chart-comments="panel">
    <div className="atlas-comments-head"><h3>Comments</h3>{thread?.enabled && <span>{commentCount(thread)}</span>}</div>
    <div className="atlas-comments-scroll" aria-busy={thread === undefined}>{thread?.enabled
      ? <CommentsBody entry={entry} thread={thread} reload={reload} chartRoot={chartRoot} />
      : <ThreadStatus thread={thread} retry={() => {
        anchor.current?.closest("dialog")?.querySelector<HTMLElement>(".pc-modal-close")?.focus({ preventScroll: true });
        retry();
      }} />}</div>
  </aside>;
}

/** Deep-page button plus NYT-style slide-out drawer from the right. */
export function ChartCommentsDrawer({ entry }: { entry: FieldVelocityGraph }) {
  const trigger = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const toolbarFallback = useCallback(() => {
    const toolbar = trigger.current?.closest(".graph-view-toolbar");
    return toolbar?.querySelector<HTMLElement>('.graph-view-tabs:not([hidden]) [aria-selected="true"]')
      ?? toolbar?.querySelector<HTMLElement>('.graph-view-actions button:not([disabled])');
  }, []);
  const onDisabled = useCallback(() => {
    if (trigger.current === document.activeElement && trigger.current?.getAttribute("aria-expanded") === "false") {
      toolbarFallback()?.focus({ preventScroll: true });
    }
  }, [toolbarFallback]);
  const { thread, reload, retry } = useThread(entry, onDisabled);
  const [open, setOpen] = useState(false);
  const mounted = useSyncExternalStore(noSubscribe, () => true, () => false);
  const chartRoot = useCallback(() => document.querySelector<HTMLElement>("[data-graph-chart]"), []);
  const off = thread?.enabled === false;
  const close = useCallback(() => {
    setOpen(false);
    (off ? toolbarFallback() : trigger.current)?.focus({ preventScroll: true });
  }, [off, toolbarFallback]);
  useLayoutEffect(() => { if (open) closeRef.current?.focus({ preventScroll: true }); }, [open]);
  useEffect(() => {
    if (!open) return;
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") { event.stopPropagation(); close(); } };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [open, close]);
  if (!commentsBuildEnabled() || (off && !open)) return null;
  const count = thread?.enabled ? commentCount(thread) : undefined;
  return <>
    <button ref={trigger} type="button" className="atlas-comments-trigger" aria-haspopup="dialog" aria-expanded={open} aria-label={commentsLabel(entry.title, count)} data-chart-comments-trigger onClick={() => open ? close() : setOpen(true)}>
      <CommentIcon /><CommentCount count={count} /></button>
    {mounted && (open || thread?.enabled) && createPortal(<>
      <div className={`atlas-comments-scrim${open ? " is-open" : ""}`} onClick={close} aria-hidden="true" />
      <section className={`atlas-comments-drawer${open ? " is-open" : ""}`} role="dialog" aria-modal="false" aria-label={`Comments on ${entry.title}`} aria-hidden={!open} inert={!open} data-chart-comments="drawer">
        <div className="atlas-comments-drawer-top"><nav className="atlas-comments-crumb" aria-label="Location"><LabosMark size={22} /><i aria-hidden="true">›</i><b>Neuro Atlas</b><i aria-hidden="true">›</i><span>Comments</span></nav>
          <button ref={closeRef} type="button" className="atlas-comments-close" aria-label="Close comments" onClick={close}><span aria-hidden="true">×</span></button></div>
        <h2 className="atlas-comments-drawer-title"><b>{count === undefined ? "Comments on" : `${count} ${count === 1 ? "comment" : "comments"} on`}</b> {entry.title}</h2>
        <p className="atlas-comments-drawer-note">Open to the Protocol Labs network. Keep it about the data: sources, method, interpretation.</p>
        <div className="atlas-comments-scroll" aria-busy={thread === undefined}>{thread?.enabled
          ? <CommentsBody entry={entry} thread={thread} reload={reload} chartRoot={chartRoot} onApplyView={close} onWantOpen={() => setOpen(true)} />
          : <ThreadStatus thread={thread} retry={() => { closeRef.current?.focus({ preventScroll: true }); retry(); }} />}</div>
      </section>
    </>, document.body)}
  </>;
}

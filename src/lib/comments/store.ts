import { randomUUID } from "node:crypto";
import { Pool, type PoolClient } from "pg";
import { COMMENT_REACTIONS, type ChartComment, type CommentPin, type CommentReaction, type CommentTeaser } from "./contracts";

export interface QueryDatabase {
  query<Row = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<{ rows: Row[]; rowCount: number | null }>;
}
export type NewComment = { chart: string; parentId: string | null; authorUid: string; authorName: string; body: string; pin: CommentPin | null; view: string | null };
export class CommentNotFound extends Error {}

type Row = { id: string; parent_id: string | null; author_uid: string; author_name: string; body: string; pin: CommentPin | null; view: string | null; created_at: Date | string; edited_at: Date | string | null };
type ReactionRow = { comment_id: string; member_uid: string; reaction: CommentReaction };

/** Private production PostgreSQL only; the pool connects lazily and has no disk or memory fallback. */
export function createCommentsDatabase(connectionString: string): QueryDatabase & { close(): Promise<void> } {
  if (!/^postgres(?:ql)?:\/\//.test(connectionString)) throw new Error("PostgreSQL configuration required");
  const pool = new Pool({ connectionString, max: 4, connectionTimeoutMillis: 5000, statement_timeout: 10000, idleTimeoutMillis: 30000 });
  const adapter = (client: Pool | PoolClient): QueryDatabase => ({
    async query<R>(sql: string, params: unknown[] = []) { const result = await client.query(sql, params); return { rows: result.rows as R[], rowCount: result.rowCount }; },
  });
  return { ...adapter(pool), close: () => pool.end() };
}

const iso = (value: Date | string) => new Date(value).toISOString();

export function createCommentStore(db: QueryDatabase) {
  async function thread(chart: string, viewerUid: string): Promise<ChartComment[]> {
    const { rows } = await db.query<Row>(
      "SELECT id, parent_id, author_uid, author_name, body, pin, view, created_at, edited_at FROM atlas_comments.comments WHERE chart = $1 AND deleted_at IS NULL ORDER BY created_at, id LIMIT 500", [chart]);
    const ids = rows.map(row => row.id);
    const reactions = ids.length ? (await db.query<ReactionRow>("SELECT comment_id, member_uid, reaction FROM atlas_comments.reactions WHERE comment_id = ANY($1::uuid[])", [ids])).rows : [];
    const byId = new Map<string, ChartComment>();
    for (const row of rows) {
      const tally = Object.fromEntries(COMMENT_REACTIONS.map(kind => [kind, { count: 0, mine: false }])) as ChartComment["reactions"];
      for (const r of reactions) if (r.comment_id === row.id) { tally[r.reaction].count++; if (r.member_uid === viewerUid) tally[r.reaction].mine = true; }
      byId.set(row.id, { id: row.id, parentId: row.parent_id, author: row.author_name, mine: row.author_uid === viewerUid, body: row.body, pin: row.pin, view: row.view, createdAt: iso(row.created_at), edited: !!row.edited_at, reactions: tally, replies: [] });
    }
    const top: ChartComment[] = [];
    // A reply whose parent was deleted is dropped with it, so a thread never loses its context.
    for (const comment of byId.values()) {
      if (!comment.parentId) top.push(comment);
      else byId.get(comment.parentId)?.replies.push(comment);
    }
    return top;
  }
  async function teaser(chart: string): Promise<CommentTeaser> {
    const { rows } = await db.query<{ count: string | number; people: string[] | null }>(
      "SELECT count(*) AS count, (SELECT array_agg(name) FROM (SELECT author_name AS name FROM atlas_comments.comments WHERE chart = $1 AND deleted_at IS NULL GROUP BY author_name ORDER BY min(created_at) LIMIT 4) names) AS people FROM atlas_comments.comments WHERE chart = $1 AND deleted_at IS NULL", [chart]);
    return { count: Number(rows[0]?.count ?? 0), people: rows[0]?.people ?? [] };
  }
  async function add(input: NewComment): Promise<string> {
    if (input.parentId) {
      const { rows } = await db.query<{ parent_id: string | null; chart: string }>("SELECT parent_id, chart FROM atlas_comments.comments WHERE id = $1 AND deleted_at IS NULL", [input.parentId]);
      if (!rows[0] || rows[0].parent_id || rows[0].chart !== input.chart) throw new CommentNotFound();
    }
    const id = randomUUID();
    await db.query("INSERT INTO atlas_comments.comments (id, chart, parent_id, author_uid, author_name, body, pin, view) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)",
      [id, input.chart, input.parentId, input.authorUid, input.authorName, input.body, input.pin ? JSON.stringify(input.pin) : null, input.view]);
    return id;
  }
  async function edit(id: string, authorUid: string, body: string) {
    const { rowCount } = await db.query("UPDATE atlas_comments.comments SET body = $3, edited_at = now() WHERE id = $1 AND author_uid = $2 AND deleted_at IS NULL", [id, authorUid, body]);
    if (!rowCount) throw new CommentNotFound();
  }
  async function remove(id: string, authorUid: string) {
    const { rowCount } = await db.query("UPDATE atlas_comments.comments SET deleted_at = now() WHERE id = $1 AND author_uid = $2 AND deleted_at IS NULL", [id, authorUid]);
    if (!rowCount) throw new CommentNotFound();
  }
  async function react(id: string, memberUid: string, reaction: CommentReaction) {
    const { rows } = await db.query("SELECT 1 FROM atlas_comments.comments WHERE id = $1 AND deleted_at IS NULL", [id]);
    if (!rows.length) throw new CommentNotFound();
    const removed = await db.query("DELETE FROM atlas_comments.reactions WHERE comment_id = $1 AND member_uid = $2 AND reaction = $3", [id, memberUid, reaction]);
    if (!removed.rowCount) await db.query("INSERT INTO atlas_comments.reactions (comment_id, member_uid, reaction) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING", [id, memberUid, reaction]);
  }
  /** Chart of a live comment, so a reaction or edit is checked against the same visibility as the thread. */
  async function chartOf(id: string) {
    const { rows } = await db.query<{ chart: string }>("SELECT chart FROM atlas_comments.comments WHERE id = $1 AND deleted_at IS NULL", [id]);
    return rows[0]?.chart ?? null;
  }
  return { thread, teaser, add, edit, remove, react, chartOf };
}
export type CommentStore = ReturnType<typeof createCommentStore>;

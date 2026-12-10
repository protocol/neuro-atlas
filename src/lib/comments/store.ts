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
  async function teasers(charts: readonly string[]): Promise<Record<string, CommentTeaser>> {
    const { rows } = await db.query<{ chart: string; count: string | number; people: string[] }>(`
      WITH authors AS (
        SELECT c.chart, c.author_name, count(*) AS n, min(c.created_at) AS first_at
        FROM atlas_comments.comments c
        WHERE c.chart = ANY($1::text[]) AND c.deleted_at IS NULL
          AND (c.parent_id IS NULL OR EXISTS (
            SELECT 1 FROM atlas_comments.comments p WHERE p.id = c.parent_id AND p.deleted_at IS NULL
          ))
        GROUP BY c.chart, c.author_name
      ), ranked AS (
        SELECT *, row_number() OVER (PARTITION BY chart ORDER BY first_at, author_name) AS rank FROM authors
      )
      SELECT chart, sum(n)::bigint AS count,
        array_agg(author_name ORDER BY rank) FILTER (WHERE rank <= 4) AS people
      FROM ranked GROUP BY chart`, [[...charts]]);
    return Object.fromEntries(rows.map(row => [row.chart, { count: Number(row.count), people: row.people }]));
  }
  async function teaser(chart: string): Promise<CommentTeaser> {
    return (await teasers([chart]))[chart] ?? { count: 0, people: [] };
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
  return { thread, teaser, teasers, add, edit, remove, react, chartOf };
}
export type CommentStore = ReturnType<typeof createCommentStore>;

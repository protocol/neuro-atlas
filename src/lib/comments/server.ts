// Server-only: imports the LabOS session reader and the PostgreSQL store.
import { z } from "zod";
import { FIELD_VELOCITY_GRAPHS, fieldVelocityGraph } from "@/data/field-velocity-links";
import { atlasDiscussionOrigin, discussionRequestOnHost } from "../discussion-origin";
import type { LabosReader } from "../labos-sign-in/server";
import { COMMENT_REACTIONS, type CommentOverview, type CommentThread } from "./contracts";
import { CommentNotFound, createCommentStore, createCommentsDatabase, type CommentStore } from "./store";

/**
 * Chart comments (docs/chart-comments.md).
 *
 * Reading the discussion and writing need a LabOS session; signed-out readers only learn how many comments there are
 * and who wrote them. Identity always comes from the server-side session cookie, never from the request body.
 */
type SignIn = { required: boolean; ready?: boolean; reader(request: Request): LabosReader | null };
type Options = { env?: Record<string, string | undefined>; store?: CommentStore; signIn: SignIn };

const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex, nofollow", "X-Content-Type-Options": "nosniff" };
const json = (value: unknown, status = 200) => Response.json(value, { status, headers });
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const fraction = z.number().finite().min(0).max(1);
const body = z.string().transform(value => value.replace(/\r\n?/g, "\n").trim()).pipe(z.string().min(1).max(2000));
const createSchema = z.object({
  chart: z.string().max(120), body, parentId: z.string().regex(uuid).nullable().optional(),
  pin: z.object({ x: fraction, y: fraction }).strict().nullable().optional(),
  view: z.string().max(600).regex(/^[A-Za-z0-9_.~%=&+,-]*$/).nullable().optional(),
}).strict();
const editSchema = z.object({ body }).strict();
const reactSchema = z.object({ reaction: z.enum(COMMENT_REACTIONS) }).strict();
class Rejected extends Error { constructor(readonly status: number, readonly code: string) { super(code); } }

const chartSlug = (value: string | null) => {
  const graph = value ? fieldVelocityGraph(value) : undefined;
  return graph && graph.slug === value ? graph.slug : null;
};
async function readJson(request: Request, limit = 8192) {
  if (!/^application\/json(?:;\s*charset=utf-8)?$/i.test(request.headers.get("Content-Type") ?? "")) throw new Rejected(415, "invalid_request");
  const text = await request.text();
  if (new TextEncoder().encode(text).length > limit) throw new Rejected(413, "too_large");
  try { return JSON.parse(text) as unknown; } catch { throw new Rejected(400, "invalid_request"); }
}

export function createCommentRoutes(options: Options) {
  const env = options.env ?? process.env;
  const config = atlasDiscussionOrigin(env);
  const { origin, staging } = config;
  const requested = env.ATLAS_COMMENTS_ENABLED === "true";
  let store = options.store ?? null;
  const databaseUrl = (staging ? env.ATLAS_COMMENTS_STAGING_DATABASE_URL : env.ATLAS_COMMENTS_DATABASE_URL)?.trim() ?? "";
  /** Comments need both the switch and LabOS sign-in; anything missing reads as "comments are off". */
  const enabled = config.valid && requested && options.signIn.required && (!staging || options.signIn.ready === true)
    && (!!store || /^postgres(?:ql)?:\/\//.test(databaseUrl));
  const db = () => store ??= createCommentStore(createCommentsDatabase(databaseUrl));

  const sameOrigin = (request: Request, required: boolean) => {
    const value = request.headers.get("Origin");
    return discussionRequestOnHost(request, config) && (!required && value === null || value === origin)
      && !["cross-site", "same-site"].includes(request.headers.get("Sec-Fetch-Site") ?? "");
  };
  // Best-effort per-process write budget per member; not a distributed guarantee.
  const budget = new Map<string, { tokens: number; at: number }>();
  const spend = (member: string) => {
    const now = Date.now(), entry = budget.get(member) ?? { tokens: 20, at: now };
    entry.tokens = Math.min(20, entry.tokens + (now - entry.at) / 6000); entry.at = now;
    if (entry.tokens < 1) return false;
    entry.tokens -= 1; budget.set(member, entry); if (budget.size > 5000) budget.delete(budget.keys().next().value!);
    return true;
  };

  async function guard(request: Request, write: boolean) {
    if (!sameOrigin(request, write)) throw new Rejected(403, "forbidden");
    if (!enabled) throw new Rejected(404, "comments_off");
    const member = options.signIn.reader(request);
    if (write && !member) throw new Rejected(401, "sign_in_required");
    if (write && !spend(member!.memberUid)) throw new Rejected(429, "slow_down");
    return member;
  }
  const handle = async (fn: () => Promise<Response>) => {
    try { return await fn(); }
    catch (error) {
      if (error instanceof Rejected) return json({ error: error.code }, error.status);
      if (error instanceof CommentNotFound) return json({ error: "not_found" }, 404);
      return json({ error: "unavailable" }, 503); // Never expose database errors.
    }
  };

  return {
    enabled,
    overview: (request: Request) => handle(async () => {
      if (!sameOrigin(request, false)) throw new Rejected(403, "forbidden");
      if (!enabled) return json({ enabled: false } satisfies CommentOverview);
      return json({ enabled: true, charts: await db().teasers(FIELD_VELOCITY_GRAPHS.map(graph => graph.slug)) } satisfies CommentOverview);
    }),
    list: (request: Request) => handle(async () => {
      if (!sameOrigin(request, false)) throw new Rejected(403, "forbidden");
      if (!enabled) return json({ enabled: false } satisfies CommentThread);
      const chart = chartSlug(new URL(request.url).searchParams.get("chart"));
      if (!chart) throw new Rejected(400, "invalid_request");
      const member = options.signIn.reader(request);
      const value: CommentThread = member
        ? { enabled: true, signedIn: true, viewer: member.name, comments: await db().thread(chart, member.memberUid) }
        : { enabled: true, signedIn: false, teaser: await db().teaser(chart) };
      return json(value);
    }),
    create: (request: Request) => handle(async () => {
      const member = (await guard(request, true))!;
      const parsed = createSchema.safeParse(await readJson(request));
      const chart = parsed.success ? chartSlug(parsed.data.chart) : null;
      if (!parsed.success || !chart) throw new Rejected(400, "invalid_request");
      const { parentId = null, pin = null, view = null } = parsed.data;
      const id = await db().add({ chart, parentId, authorUid: member.memberUid, authorName: member.name, body: parsed.data.body, pin: parentId ? null : pin, view: view || null });
      return json({ id }, 201);
    }),
    edit: (request: Request, id: string) => handle(async () => {
      const member = (await guard(request, true))!;
      if (!uuid.test(id)) throw new Rejected(404, "not_found");
      const parsed = editSchema.safeParse(await readJson(request));
      if (!parsed.success) throw new Rejected(400, "invalid_request");
      await db().edit(id, member.memberUid, parsed.data.body);
      return new Response(null, { status: 204, headers });
    }),
    remove: (request: Request, id: string) => handle(async () => {
      const member = (await guard(request, true))!;
      if (!uuid.test(id)) throw new Rejected(404, "not_found");
      await db().remove(id, member.memberUid);
      return new Response(null, { status: 204, headers });
    }),
    react: (request: Request, id: string) => handle(async () => {
      const member = (await guard(request, true))!;
      if (!uuid.test(id)) throw new Rejected(404, "not_found");
      const parsed = reactSchema.safeParse(await readJson(request));
      if (!parsed.success) throw new Rejected(400, "invalid_request");
      await db().react(id, member.memberUid, parsed.data.reaction);
      return new Response(null, { status: 204, headers });
    }),
  };
}

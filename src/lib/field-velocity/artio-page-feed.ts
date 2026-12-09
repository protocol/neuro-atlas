import { createHash } from 'node:crypto';
import { z } from 'zod';

export const ARTIO_GRAPHQL_URL = 'https://api.artio.so/v1/graphql';
export const ARTIO_FEED_ORG = 'polaris';
export const CITATION_FEED_PAGE = 'neuro-atlas-citation-feed';
export const TRENDS_FEED_PAGE = 'neuro-atlas-trends-feed';
export const PUBLICATIONS_FEED_PAGE = 'neuro-atlas-publications-feed';
export const PERFORMANCE_FEED_PAGE = 'neuro-atlas-performance-feed';
export const MAX_FEED_PAGE_BYTES = 1_200_000;
export const MAX_PUBLICATIONS_PAGE_BYTES = 2_300_000;
export const PAGE_DEADLINE_MS = 10_000;
export const CONTENT_HOST_SUFFIX = '.r2.cloudflarestorage.com';
export const CONTENT_PATH_PREFIX = '/static-pages/';
export type PageFetch = (url: string, options: RequestInit) => Promise<Response>;
export type PageFeed = { text: string; revision: string };
export type PageFiles = { texts: Record<string, string>; revision: string };

const LOOKUP = 'query($o:String!,$n:String!){publishedStaticPageByName(orgName:$o,name:$n){contentUrl}}';
const lookup = z.object({ data: z.object({ publishedStaticPageByName: z.object({ contentUrl: z.string().url() }) }) });
const meta = z.object({ feed: z.string(), sha256: z.string().regex(/^[a-f0-9]{64}$/), bytes: z.number().int().positive(), generated: z.string(), schemaVersion: z.number().nullable() }).strict();

/** A content hash stands in for the commit id: the feed text is immutable per hash. */
export const feedRevision = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 40);

/** Inverts the page writer's escaping, which refuses a feed that does not round-trip, so the hash is of the original file text. */
export function extractJsonBlock(html: string, id: string) {
  const opening = `<script type="application/json" id="${id}">`;
  if (html.split(opening).length !== 2) throw new Error(`Expected exactly one ${id} block`);
  const start = html.indexOf(opening) + opening.length;
  const end = html.indexOf('</script>', start);
  if (end < 0) throw new Error(`Unclosed ${id} block`);
  const body = html.slice(start, end);
  if (body.includes('</') || body.includes('<!--')) throw new Error(`Unescaped markup in ${id} block`);
  return body.replaceAll('<\\/', '</').replaceAll('\\u003c!--', '<!--').replaceAll('\\u2028', ' ').replaceAll('\\u2029', ' ');
}

const fileMeta = z.object({ path: z.string(), sha256: z.string().regex(/^[a-f0-9]{64}$/), bytes: z.number().int().positive() }).strict();
const filesMeta = z.object({ feed: z.string(), generated: z.string(), cycle: z.string(), schemaVersion: z.number().nullable(), files: z.record(z.string(), fileMeta) }).strict();

export function readFeedPage(html: string, feedPath: string): PageFeed {
  const text = extractJsonBlock(html, 'feed');
  const info = meta.parse(JSON.parse(extractJsonBlock(html, 'meta')));
  if (info.feed !== feedPath || info.bytes !== Buffer.byteLength(text) || info.sha256 !== createHash('sha256').update(text).digest('hex')) throw new Error('Feed page does not match its meta block');
  return { text, revision: feedRevision(text) };
}

/** One block per file, keyed by block id; `paths` maps each block id to the feed file path the page must declare. */
export function readFeedFilesPage(html: string, feedName: string, paths: Record<string, string>): PageFiles {
  const ids = Object.keys(paths).sort();
  const info = filesMeta.parse(JSON.parse(extractJsonBlock(html, 'meta')));
  if (info.feed !== feedName || Object.keys(info.files).sort().join() !== ids.join()) throw new Error('Feed page does not match its meta block');
  const texts: Record<string, string> = {};
  for (const id of ids) {
    const text = extractJsonBlock(html, id);
    const entry = info.files[id];
    if (entry.path !== paths[id] || entry.bytes !== Buffer.byteLength(text) || entry.sha256 !== createHash('sha256').update(text).digest('hex')) throw new Error('Feed page does not match its meta block');
    texts[id] = text;
  }
  return { texts, revision: feedRevision(ids.map(id => texts[id]).join('\0')) };
}

async function readBounded(response: Response, label: string, maxBytes: number) {
  if (!response.body) throw new Error(`Empty ${label} body`);
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) { await reader.cancel(); throw new Error(`${label} too large`); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  return Buffer.concat(chunks).toString('utf8');
}

async function get(url: string, fetcher: PageFetch, init: RequestInit, type: RegExp, label: string, signal: AbortSignal, maxBytes = MAX_FEED_PAGE_BYTES) {
  const response = await fetcher(url, { ...init, redirect: 'error', cache: 'no-store', signal });
  if (response.status !== 200 || response.redirected || !type.test(response.headers.get('content-type') ?? '')) throw new Error(`Invalid ${label} HTTP response`);
  return readBounded(response, label, maxBytes);
}

async function fetchPageHtml(page: string, fetcher: PageFetch, maxBytes: number) {
  const signal = AbortSignal.timeout(PAGE_DEADLINE_MS);
  const answer = lookup.parse(JSON.parse(await get(ARTIO_GRAPHQL_URL, fetcher, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ query: LOOKUP, variables: { o: ARTIO_FEED_ORG, n: page } }) }, /^application\/json(;|$)/i, 'Feed page lookup', signal)));
  const url = new URL(answer.data.publishedStaticPageByName.contentUrl);
  if (url.protocol !== 'https:' || !url.hostname.endsWith(CONTENT_HOST_SUFFIX) || !url.pathname.startsWith(CONTENT_PATH_PREFIX)) throw new Error('Feed page URL is not a published page object');
  return get(url.href, fetcher, { headers: { Accept: 'text/html' } }, /^text\/html(;|$)/i, 'Feed page', signal, maxBytes);
}

function reasonOf(error: unknown) {
  if (error instanceof SyntaxError) return 'not valid JSON';
  if (error instanceof z.ZodError) return `unexpected shape at ${error.issues[0]?.path.join('.') || 'root'}`;
  return (error instanceof Error ? error.message : String(error)).slice(0, 160);
}

/** Logs the page name and the reason, never the body. */
export async function warnOnReject<T>(page: string, load: () => Promise<T>): Promise<T> {
  try {
    return await load();
  } catch (error) {
    console.warn(`Artio page ${page} rejected: ${reasonOf(error)}`);
    throw error;
  }
}

export function fetchFeedPage(page: string, feedPath: string, fetcher: PageFetch = fetch): Promise<PageFeed> {
  return warnOnReject(page, async () => readFeedPage(await fetchPageHtml(page, fetcher, MAX_FEED_PAGE_BYTES), feedPath));
}

export function fetchFeedFilesPage(page: string, feedName: string, paths: Record<string, string>, fetcher: PageFetch = fetch, maxBytes = MAX_PUBLICATIONS_PAGE_BYTES): Promise<PageFiles> {
  return warnOnReject(page, async () => readFeedFilesPage(await fetchPageHtml(page, fetcher, maxBytes), feedName, paths));
}

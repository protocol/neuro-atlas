import { readFileSync } from 'node:fs';
import { unstable_cache } from 'next/cache';
import { validateTrendsBundle } from './google-trends-feed';
import { BUNDLED_TRENDS_REVISION, bundledTrends } from './google-trends-default';
import { createRevisionStore, failFast, resolveRevision } from './page-cache';
import { fetchLatestTrendsRelease, fetchTrendsPage, fetchTrendsRevision, retainingTrendsReader, type RevisionTrends, TRENDS_REVISION } from './google-trends-reader';

// Literal paths keep original captures in Next's output-file tracing. Validate, do not trust casts.
const archived = validateTrendsBundle({ version: 1, sources: {
  neurotech: {
    raw: readFileSync(process.cwd() + '/docs/google-trends/source/neurotech.raw.json', 'utf8'),
    request: readFileSync(process.cwd() + '/docs/google-trends/source/neurotech.request.json', 'utf8'),
  },
  neuralink: {
    raw: readFileSync(process.cwd() + '/docs/google-trends/source/neuralink.raw.json', 'utf8'),
    request: readFileSync(process.cwd() + '/docs/google-trends/source/neuralink.request.json', 'utf8'),
  },
} });
const bundled = validateTrendsBundle({ version: 1, sources: {
  neurotech: {
    raw: readFileSync(process.cwd() + '/docs/google-trends/bundled-20261106/source/neurotech.raw.json', 'utf8'),
    request: readFileSync(process.cwd() + '/docs/google-trends/bundled-20261106/source/neurotech.request.json', 'utf8'),
  },
  neuralink: {
    raw: readFileSync(process.cwd() + '/docs/google-trends/bundled-20261106/source/neuralink.raw.json', 'utf8'),
    request: readFileSync(process.cwd() + '/docs/google-trends/bundled-20261106/source/neuralink.request.json', 'utf8'),
  },
} });
if (JSON.stringify(bundled.snapshot) !== JSON.stringify(bundledTrends.snapshot)) throw new Error('Bundled Trends provenance mismatch');
export const verifiedBundledTrends = { ...bundled, revision: BUNDLED_TRENDS_REVISION };
const accepted = createRevisionStore<RevisionTrends>('google-trends-accepted-v1');
const cachedPageLookup = unstable_cache(async () => fetchTrendsPage().catch(() => null), ['google-trends-page-lookup-v1'], { revalidate: 60 });
const cachedRevision = unstable_cache(fetchTrendsRevision, ['google-trends-immutable-v1'], { revalidate: false });
export async function getTrendsRevision(revision: string) {
  if (!TRENDS_REVISION.test(revision)) throw new Error('Invalid Trends revision');
  if (revision === 'c5a18cfb03746c0e048e425fac82259488d089a4') return { ...archived, revision };
  if (revision === BUNDLED_TRENDS_REVISION) return verifiedBundledTrends;
  return resolveRevision(revision, { held: accepted.get, latest: getLatestTrends, branch: cachedRevision, page: cachedPageLookup, keep: accepted.put });
}

// Only successful, validated full bundles enter Next's durable Data Cache. Failed
// revalidation leaves the preceding cached value; process/cold-start fallback is verified too.
const cachedLatest = unstable_cache(() => fetchLatestTrendsRelease(), ['google-trends-latest-v2'], { revalidate: 3600 });
const retained = retainingTrendsReader(failFast(cachedLatest), verifiedBundledTrends);
export async function getLatestTrends() {
  const release = await retained();
  if (release.revision !== BUNDLED_TRENDS_REVISION) await accepted.put(release);
  return release;
}
export async function trendsLatestResponse(load: () => Promise<RevisionTrends> = getLatestTrends) {
  const { revision, snapshot } = await load();
  return Response.json({ revision, snapshot }, { headers: { 'Cache-Control': 'private, no-store', 'X-Trends-Revision': revision } });
}

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fixture } from './helpers/citation-fixture.mjs';
import { feedPage, pageFetcher, lookupResponse } from './helpers/feed-page-fixture.mjs';
import { fetchFeedPage, readFeedPage, extractJsonBlock, feedRevision, TRENDS_FEED_PAGE } from '../src/lib/field-velocity/artio-page-feed.ts';
import { fetchCitationPage, fetchLatestCitationRelease, CITATION_FEED_PATH } from '../src/lib/field-velocity/citation-latency-reader.ts';
import { fetchTrendsPage, fetchLatestTrendsRelease, TRENDS_FEED_PATH } from '../src/lib/field-velocity/google-trends-reader.ts';
import { bundledCitation } from '../src/lib/field-velocity/citation-latency-bundled.ts';

const trendsBundle = dir => ({ version: 1, sources: Object.fromEntries(['neurotech', 'neuralink'].map(id => [id, { raw: readFileSync(`${dir}/${id}.raw.json`, 'utf8'), request: readFileSync(`${dir}/${id}.request.json`, 'utf8') }])) });
const olderTrends = trendsBundle('docs/google-trends/source');
const newerTrends = trendsBundle('docs/google-trends/bundled-20261106/source');
const gone = () => { throw new Error('source unavailable'); };
const tricky = { items: ['x </script><script>alert(1)</script>', 'a <!-- <script> --> b', 'sep \u2028 \u2029', 'caf\u00e9 \u4e2d "q" \\ \\/'] };

test('extractor returns the exact feed text, including escaped markup and line separators', () => {
  const { html, text } = feedPage(tricky, 'f.json');
  assert.equal(html.split('</script>').length, 3);
  assert.equal(extractJsonBlock(html, 'feed'), text);
  assert.deepEqual(JSON.parse(extractJsonBlock(html, 'feed')), tricky);
  assert.equal(readFeedPage(html, 'f.json').revision, feedRevision(text));
  assert.match(feedRevision(text), /^[a-f0-9]{40}$/);
});

test('extractor refuses missing, duplicate, unclosed, commented-out and unescaped blocks', () => {
  const { html } = feedPage({ a: 1 }, 'f.json');
  const feedBlock = '<script type="application/json" id="feed">{}</script>';
  assert.throws(() => extractJsonBlock('<html></html>', 'feed'));
  assert.throws(() => extractJsonBlock(html + feedBlock, 'feed'));
  assert.throws(() => extractJsonBlock('<script type="application/json" id="feed">{}', 'feed'));
  assert.throws(() => extractJsonBlock('<script type="application/json" id="feed">{"a":"<!-- x"}</script>', 'feed'));
  assert.throws(() => extractJsonBlock('<script type="application/json" id="feed">{"a":"</b>"}</script>', 'feed'));
  assert.throws(() => extractJsonBlock(`<!-- ${feedBlock} -->` + html, 'feed'));
});

test('meta must match the feed text and the expected feed path', () => {
  const { html } = feedPage({ a: 1 }, 'f.json');
  assert.throws(() => readFeedPage(html.replace('"a": 1', '"a": 2'), 'f.json'));
  assert.throws(() => readFeedPage(html, 'other.json'));
  assert.throws(() => readFeedPage(feedPage({ a: 1 }, 'f.json', { bytes: 3 }).html, 'f.json'));
  assert.throws(() => readFeedPage(feedPage({ a: 1 }, 'f.json', { extra: true }).html, 'f.json'));
});

test('lookup is one anonymous POST, then one GET of the returned https URL without redirects', async () => {
  const calls = [];
  const { html, text } = feedPage({ a: 1 }, 'f.json');
  const page = await fetchFeedPage('some-page', 'f.json', pageFetcher(html, calls));
  assert.equal(page.text, text);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, 'https://api.artio.so/v1/graphql');
  assert.equal(calls[0].options.method, 'POST');
  assert.deepEqual(JSON.parse(calls[0].options.body).variables, { o: 'polaris', n: 'some-page' });
  assert.equal(calls[1].url, 'https://acct.r2.cloudflarestorage.com/static-pages/abc/page.html.gz?sig=1');
  for (const call of calls) { assert.equal(call.options.redirect, 'error'); assert.ok(call.options.signal); assert.equal(call.options.headers.Authorization, undefined); }
});

test('page transport failures are rejected', async () => {
  const { html } = feedPage({ a: 1 }, 'f.json');
  const run = fetcher => fetchFeedPage('p', 'f.json', fetcher);
  await assert.rejects(run(async () => Response.json({ data: { publishedStaticPageByName: null } })));
  await assert.rejects(run(async () => new Response('{}', { status: 503 })));
  await assert.rejects(run(async () => lookupResponse('http://acct.r2.cloudflarestorage.com/static-pages/x')));
  await assert.rejects(run(pageFetcher(() => new Response(html, { status: 404, headers: { 'content-type': 'text/html' } }))));
  await assert.rejects(run(pageFetcher(() => new Response(html, { headers: { 'content-type': 'application/json' } }))));
  await assert.rejects(run(pageFetcher(() => new Response(' '.repeat(1_200_001), { headers: { 'content-type': 'text/html' } }))));
});

test('oversized page bodies are canceled while streaming', async () => {
  let chunks = 0, canceled = false;
  const stream = new ReadableStream({ pull(c) { if (++chunks <= 30) c.enqueue(new Uint8Array(100_000)); else c.close(); }, cancel() { canceled = true; } });
  await assert.rejects(fetchFeedPage('p', 'f.json', pageFetcher(() => new Response(stream, { headers: { 'content-type': 'text/html' } }))));
  assert.equal(canceled, true);
  assert.ok(chunks < 30);
});

test('citation page runs the same bundle validation as the branch source', async () => {
  const good = feedPage(fixture(), CITATION_FEED_PATH);
  const release = await fetchCitationPage(pageFetcher(good.html));
  assert.equal(release.revision, feedRevision(good.text));
  assert.equal(release.bundle.provenance.generatedAt, fixture().provenance.generatedAt);
  await assert.rejects(fetchCitationPage(pageFetcher(feedPage({ ...fixture(), private: true }, CITATION_FEED_PATH).html)));
  await assert.rejects(fetchCitationPage(pageFetcher(feedPage(fixture(), TRENDS_FEED_PAGE).html)));
});

function citationFetcher({ page, branch }) {
  const sha = '2'.repeat(40);
  return async (url, options) => {
    if (url.includes('api.artio.so') || url.includes('r2.cloudflarestorage.com')) return page instanceof Error ? gone() : pageFetcher(page.html)(url, options);
    if (branch instanceof Error) return gone();
    return Response.json(url.includes('api.github.com') ? { object: { sha } } : branch);
  };
}

test('latest citation takes the newest valid release of page and branch, page on a tie', async () => {
  const older = fixture(), newer = bundledCitation.bundle;
  const pageOf = bundle => feedPage(bundle, CITATION_FEED_PATH);
  const tie = await fetchLatestCitationRelease(citationFetcher({ page: pageOf(older), branch: older }));
  assert.equal(tie.revision, feedRevision(pageOf(older).text));
  const pageNewer = await fetchLatestCitationRelease(citationFetcher({ page: pageOf(newer), branch: older }));
  assert.equal(pageNewer.revision, feedRevision(pageOf(newer).text));
  const branchNewer = await fetchLatestCitationRelease(citationFetcher({ page: pageOf(older), branch: newer }));
  assert.equal(branchNewer.revision, '2'.repeat(40));
});

test('latest citation falls back when either source fails or validates worse', async () => {
  const good = feedPage(fixture(), CITATION_FEED_PATH);
  assert.equal((await fetchLatestCitationRelease(citationFetcher({ page: new Error(), branch: fixture() }))).revision, '2'.repeat(40));
  assert.equal((await fetchLatestCitationRelease(citationFetcher({ page: good, branch: new Error() }))).revision, feedRevision(good.text));
  const broken = feedPage({ ...fixture(), private: true }, CITATION_FEED_PATH);
  assert.equal((await fetchLatestCitationRelease(citationFetcher({ page: broken, branch: fixture() }))).revision, '2'.repeat(40));
  await assert.rejects(fetchLatestCitationRelease(citationFetcher({ page: new Error(), branch: new Error() })));
});

test('trends page validates the bundle and the latest release takes the newest end date', async () => {
  const page = bundle => feedPage(bundle, TRENDS_FEED_PATH);
  const release = await fetchTrendsPage(pageFetcher(page(newerTrends).html));
  assert.equal(release.revision, feedRevision(page(newerTrends).text));
  await assert.rejects(fetchTrendsPage(pageFetcher(page({ version: 2, sources: newerTrends.sources }).html)));
  const fetcherFor = (pageBundle, branchBundle) => async (url, options) => {
    if (url.includes('api.artio.so') || url.includes('r2.cloudflarestorage.com')) return pageBundle ? pageFetcher(page(pageBundle).html)(url, options) : gone();
    if (!branchBundle) return gone();
    return Response.json(url.includes('api.github.com') ? { object: { sha: '3'.repeat(40) } } : branchBundle);
  };
  assert.equal((await fetchLatestTrendsRelease(fetcherFor(newerTrends, olderTrends))).revision, feedRevision(page(newerTrends).text));
  assert.equal((await fetchLatestTrendsRelease(fetcherFor(olderTrends, newerTrends))).revision, '3'.repeat(40));
  assert.equal((await fetchLatestTrendsRelease(fetcherFor(null, olderTrends))).revision, '3'.repeat(40));
  assert.equal((await fetchLatestTrendsRelease(fetcherFor(olderTrends, null))).revision, feedRevision(page(olderTrends).text));
  await assert.rejects(fetchLatestTrendsRelease(fetcherFor(null, null)));
});

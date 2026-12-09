import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { feedFilesPage, pageFetcher } from './helpers/feed-page-fixture.mjs';
import { fetchFeedFilesPage, readFeedFilesPage, feedRevision, PUBLICATIONS_FEED_PAGE } from '../src/lib/field-velocity/artio-page-feed.ts';
import { fetchPublicationPage, fetchLatestPublicationRelease, createPublicationSourceServer, PUBLICATION_PAGE_FILES } from '../src/lib/publication-feed-server.ts';
import { PUBLICATION_SNAPSHOT_PATH, PUBLICATION_MANIFEST_PATH, validatePublicationSnapshot } from '../scripts/weekly-publications-feed.ts';

const dir = 'tests/fixtures/publications-feed';
const real = { snapshot: readFileSync(`${dir}/snapshot.json`, 'utf8'), manifest: readFileSync(`${dir}/manifest.json`, 'utf8') };
const capturedAt = JSON.parse(real.manifest).capturedAt;
const options = { now: () => new Date(Date.parse(capturedAt) + 86_400_000) };
const gone = () => { throw new Error('source unavailable'); };
const pageOf = (files = real, overrides) => feedFilesPage(files, PUBLICATION_PAGE_FILES, overrides);
const withSnapshot = (mutate) => {
  const snapshot = JSON.parse(real.snapshot);
  mutate(snapshot);
  const text = JSON.stringify(snapshot, null, 2) + '\n';
  return { snapshot: text, manifest: real.manifest };
};

const rebound = capturedAtValue => {
  const snapshot = JSON.parse(real.snapshot);
  snapshot.source.capturedAt = capturedAtValue;
  const snapshotText = JSON.stringify(snapshot, null, 2) + '\n';
  const manifest = JSON.parse(real.manifest);
  Object.assign(manifest, { capturedAt: capturedAtValue, snapshotSha256: createHash('sha256').update(snapshotText).digest('hex') });
  manifest.sourceProof.acquisitionCompletedAt = capturedAtValue;
  return { snapshot: snapshotText, manifest: JSON.stringify(manifest, null, 2) + '\n' };
};

function releaseFetcher({ page, branch }) {
  const sha = '4'.repeat(40);
  return async (url, init) => {
    if (url.includes('api.artio.so') || url.includes('r2.cloudflarestorage.com')) return page instanceof Error ? gone() : pageFetcher(page)(url, init);
    if (branch instanceof Error) return gone();
    if (url.includes('api.github.com')) return Response.json({ object: { sha } });
    const path = url.split(`${sha}/`)[1];
    const text = path === PUBLICATION_SNAPSHOT_PATH ? branch.snapshot : path === PUBLICATION_MANIFEST_PATH ? branch.manifest : '{"$schema":"https://openapi.vercel.sh/vercel.json","git":{"deploymentEnabled":false}}\n';
    return new Response(text, { headers: { 'content-type': 'text/plain; charset=utf-8' } });
  };
}

test('publications page returns the exact text of both files, with a content revision', () => {
  const page = readFeedFilesPage(pageOf(), 'publications', PUBLICATION_PAGE_FILES);
  assert.equal(page.texts.snapshot, real.snapshot);
  assert.equal(page.texts.manifest, real.manifest);
  assert.match(page.revision, /^[a-f0-9]{40}$/);
  assert.equal(page.revision, feedRevision(real.manifest + '\0' + real.snapshot));
});

test('publications page refuses a changed file, path, feed name, file set or meta field', () => {
  const read = html => readFeedFilesPage(html, 'publications', PUBLICATION_PAGE_FILES);
  assert.throws(() => read(pageOf().replace('"schemaVersion": 1', '"schemaVersion": 7')));
  assert.throws(() => read(pageOf(real, { feed: 'citation' })));
  assert.throws(() => read(pageOf(real, { extra: true })));
  assert.throws(() => read(pageOf({ snapshot: real.snapshot })));
  assert.throws(() => read(feedFilesPage(real, { snapshot: 'other.json', manifest: PUBLICATION_MANIFEST_PATH })));
  assert.throws(() => read(pageOf().replace('<script type="application/json" id="manifest">', '<script type="application/json" id="manifest">{}</script><script type="application/json" id="manifest">')));
});

test('a 2 MB page is read; the lookup is the same anonymous two-step', async () => {
  const calls = [];
  const filler = JSON.stringify({ pad: 'x'.repeat(1_900_000) });
  const big = pageOf({ ...real, snapshot: filler });
  assert.ok(Buffer.byteLength(big) > 1_900_000);
  const page = await fetchFeedFilesPage(PUBLICATIONS_FEED_PAGE, 'publications', PUBLICATION_PAGE_FILES, pageFetcher(big, calls));
  assert.equal(page.texts.snapshot, filler);
  assert.equal(calls.length, 2);
  assert.deepEqual(JSON.parse(calls[0].options.body).variables, { o: 'polaris', n: 'neuro-atlas-publications-feed' });
  for (const call of calls) { assert.equal(call.options.redirect, 'error'); assert.equal(call.options.headers.Authorization, undefined); }
});

test('an oversized publications page is canceled while streaming', async () => {
  let chunks = 0, canceled = false;
  const stream = new ReadableStream({ pull(c) { if (++chunks <= 40) c.enqueue(new Uint8Array(100_000)); else c.close(); }, cancel() { canceled = true; } });
  await assert.rejects(fetchFeedFilesPage('p', 'publications', PUBLICATION_PAGE_FILES, pageFetcher(() => new Response(stream, { headers: { 'content-type': 'text/html' } }))));
  assert.equal(canceled, true);
  assert.ok(chunks < 40);
});

test('page transport failures are rejected for publications', async () => {
  const run = fetcher => fetchFeedFilesPage('p', 'publications', PUBLICATION_PAGE_FILES, fetcher);
  await assert.rejects(run(async () => Response.json({ data: { publishedStaticPageByName: null } })));
  await assert.rejects(run(async () => Response.json({ errors: [{ message: 'Not Found' }] }, { status: 404 })));
  await assert.rejects(run(pageFetcher(() => new Response(pageOf(), { status: 404, headers: { 'content-type': 'application/json' } }))));
});

test('publication page runs the same file validation as the branch source', async () => {
  const release = await fetchPublicationPage(pageFetcher(pageOf()), options);
  assert.equal(release.snapshot.source.capturedAt, capturedAt);
  await assert.rejects(fetchPublicationPage(pageFetcher(pageOf(withSnapshot(s => { s.source.note = 'changed'; }))), options), 'manifest must bind the snapshot');
  await assert.rejects(fetchPublicationPage(pageFetcher(pageOf({ snapshot: real.snapshot, manifest: real.manifest.replace('"testOnly": false', '"testOnly": true') })), options));
  await assert.rejects(fetchPublicationPage(pageFetcher(pageOf({ snapshot: real.snapshot, manifest: JSON.stringify(JSON.parse(real.manifest)) })), options), 'only normalized bytes publish');
});

test('latest publication takes the newest valid release of page and branch, page on a tie', async () => {
  const pageRevision = (await fetchPublicationPage(pageFetcher(pageOf()), options)).revision;
  assert.equal((await fetchLatestPublicationRelease(releaseFetcher({ page: pageOf(), branch: real }), options)).revision, pageRevision);
  const olderRelease = rebound('2026-11-20T09:00:00+00:00'), newerRelease = rebound('2026-12-01T09:00:00+00:00');
  assert.equal((await fetchLatestPublicationRelease(releaseFetcher({ page: pageOf(), branch: olderRelease }), options)).revision, pageRevision);
  assert.equal((await fetchLatestPublicationRelease(releaseFetcher({ page: pageOf(), branch: newerRelease }), options)).revision, '4'.repeat(40));
  const branchOnly = await fetchLatestPublicationRelease(releaseFetcher({ page: new Error(), branch: real }), options);
  assert.equal(branchOnly.revision, '4'.repeat(40));
  assert.equal((await fetchLatestPublicationRelease(releaseFetcher({ page: pageOf(), branch: new Error() }), options)).revision, pageRevision);
  const broken = pageOf(withSnapshot(s => { s.source.note = 'changed'; }));
  assert.equal((await fetchLatestPublicationRelease(releaseFetcher({ page: broken, branch: real }), options)).revision, '4'.repeat(40));
  await assert.rejects(fetchLatestPublicationRelease(releaseFetcher({ page: new Error(), branch: new Error() }), options));
});

test('server guards still apply to a page release: freshness, retained last good, revision shape', async () => {
  const initial = await validatePublicationSnapshot(JSON.parse(real.snapshot));
  const load = fetcher => () => fetchLatestPublicationRelease(fetcher, options);
  const fresh = createPublicationSourceServer(initial, load(releaseFetcher({ page: pageOf(), branch: new Error() })), options);
  const got = await fresh();
  assert.match(got.revision, /^[a-f0-9]{40}$/);
  assert.deepEqual(got.snapshot, initial);
  const stale = createPublicationSourceServer(initial, load(releaseFetcher({ page: pageOf(), branch: new Error() })), { now: () => new Date(Date.parse(capturedAt) + 30 * 86_400_000) });
  assert.equal((await stale()).revision, 'bundled');
  const down = createPublicationSourceServer(initial, load(releaseFetcher({ page: new Error(), branch: new Error() })), options);
  assert.equal((await down()).revision, 'bundled');
});

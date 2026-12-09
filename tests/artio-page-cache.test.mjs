import test from 'node:test';
import assert from 'node:assert/strict';
import { feedPage, htmlResponse, lookupResponse, pageFetcher } from './helpers/feed-page-fixture.mjs';
import { CONTENT_HOST_SUFFIX, PAGE_DEADLINE_MS, fetchFeedPage, warnOnReject } from '../src/lib/field-velocity/artio-page-feed.ts';
import { createRevisionStore, failFast, resolveRevision } from '../src/lib/field-velocity/page-cache.ts';

const release = revision => ({ revision });
const quiet = async run => {
  const warn = console.warn;
  const lines = [];
  console.warn = line => lines.push(line);
  try { return [await run(), lines]; } finally { console.warn = warn; }
};

test('a page object must sit on the storage host under the page path', async () => {
  const { html } = feedPage({ a: 1 }, 'f.json');
  const [, lines] = await quiet(async () => {
    for (const url of ['https://evil.example/static-pages/x', 'https://acct.r2.cloudflarestorage.com.evil.example/static-pages/x', 'https://acct.r2.cloudflarestorage.com/other/x', 'https://r2.cloudflarestorage.com/static-pages/x']) {
      await assert.rejects(fetchFeedPage('p', 'f.json', async u => u.includes('api.artio.so') ? lookupResponse(url) : htmlResponse(html)), url);
    }
  });
  assert.equal(lines.length, 4);
  assert.ok(CONTENT_HOST_SUFFIX.startsWith('.'));
});

test('lookup and download share one deadline', async () => {
  const { html } = feedPage({ a: 1 }, 'f.json');
  const calls = [];
  await fetchFeedPage('p', 'f.json', pageFetcher(html, calls));
  assert.equal(calls[0].options.signal, calls[1].options.signal);
  assert.equal(PAGE_DEADLINE_MS, 10_000);
});

test('one warning per rejected page names the page and the reason, never the body', async () => {
  const secret = 'SECRET-BODY-TEXT';
  const [outcome, lines] = await quiet(() => fetchFeedPage('some-page', 'f.json', async url => url.includes('api.artio.so') ? lookupResponse() : htmlResponse(`<script type="application/json" id="meta">{"x":"${secret}</script>`)).then(() => 'ok', () => 'rejected'));
  assert.equal(outcome, 'rejected');
  assert.equal(lines.length, 1);
  assert.match(lines[0], /^Artio page some-page rejected: /);
  assert.ok(!lines[0].includes(secret));
  const [, json] = await quiet(() => fetchFeedPage('p', 'f.json', async url => url.includes('api.artio.so') ? Response.json('SECRET-BODY-TEXT{') : htmlResponse('')).catch(() => {}));
  assert.equal(json.length, 1);
  assert.ok(!json[0].includes(secret));
  const [, none] = await quiet(() => warnOnReject('p', async () => 1));
  assert.equal(none.length, 0);
});

test('failFast repeats the last failure for the hold time, then tries again', async () => {
  let clock = 0, calls = 0, fail = true;
  const load = failFast(async () => { calls += 1; if (fail) throw new Error('down'); return 'ok'; }, 60_000, () => clock);
  await assert.rejects(load());
  await assert.rejects(load());
  assert.equal(calls, 1);
  clock = 61_000;
  fail = false;
  assert.equal(await load(), 'ok');
  assert.equal(await load(), 'ok');
  assert.equal(calls, 3);
});

test('the revision store serves what was put from memory, and keeps only the newest 32', async () => {
  const store = createRevisionStore('test-store-v1', 2);
  for (const name of ['a', 'b', 'c']) await store.put(release(name));
  assert.equal(await store.get('a'), undefined);
  assert.deepEqual(await store.get('c'), release('c'));
  assert.equal(await store.get('never-put'), undefined);
});

function sources(over = {}) {
  const calls = [];
  const note = (name, value) => async (...args) => { calls.push(name); return typeof value === 'function' ? value(...args) : value; };
  return { calls, sources: { held: note('held', undefined), latest: note('latest', release('latest')), branch: note('branch', () => { throw new Error('404'); }), page: note('page', null), keep: note('keep', undefined), ...over } };
}

test('an unknown revision costs no page fetch before the cached latest and the branch', async () => {
  const { calls, sources: s } = sources();
  await assert.rejects(resolveRevision('x'.repeat(40), s));
  assert.deepEqual(calls, ['held', 'latest', 'branch', 'page']);
});

test('an accepted release or the cached latest answers without any outbound call', async () => {
  const held = sources({ held: async () => release('r') });
  assert.deepEqual(await resolveRevision('r', held.sources), release('r'));
  assert.deepEqual(held.calls, []);
  const latest = sources();
  assert.deepEqual(await resolveRevision('latest', latest.sources), release('latest'));
  assert.deepEqual(latest.calls, ['held', 'latest']);
});

test('an older page release is served from the page lookup after the branch fails, and kept', async () => {
  const { calls, sources: s } = sources({ page: async () => release('older') });
  assert.deepEqual(await resolveRevision('older', s), release('older'));
  assert.deepEqual(calls.slice(-1), ['keep']);
});

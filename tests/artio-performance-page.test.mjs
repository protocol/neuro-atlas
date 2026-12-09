import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import { feedPage, pageFetcher } from './helpers/feed-page-fixture.mjs';
import { createHash } from 'node:crypto';
import { PERFORMANCE_FEED_PATH, fetchLatestPerformanceRelease, fetchPerformancePage, retainingPerformanceReader } from '../src/lib/field-velocity/performance-reader.ts';
import { bundledPerformance, parsePerformanceText, parsePerformanceView } from '../src/lib/field-velocity/performance-view.ts';
import { performanceLatestResponse } from '../src/lib/field-velocity/performance-server.ts';
import { usePerformanceView, ProvidedPerformanceCurves } from '../src/components/performance-provider.tsx';
import { PerformanceCurves } from '../src/components/performance-curves.tsx';
import { selectPerformance } from '../src/lib/field-velocity/performance.ts';
import { mount, settle } from './modal-helpers.mjs';

const committedFile = JSON.parse(readFileSync('src/data/field-velocity/neurotech.snapshot.json', 'utf8'));
const provenance = JSON.parse(readFileSync('src/data/field-velocity/neurotech.snapshot.json.provenance.json', 'utf8'));
const committed = bundledPerformance;
const gone = () => { throw new Error('page unavailable'); };
const exportOf = (generatedAt, edit = feed => feed) => edit({ ...structuredClone(committedFile), generatedAt });
const pageOf = (feed, overrides) => feedPage(feed, PERFORMANCE_FEED_PATH, overrides);
const frontier = feed => feed.records.find(r => r.instrument === 'performance_curves');

test('the performance page is read with the site schema and gets a content revision', async () => {
  const feed = exportOf('2026-11-30T17:25:52.549Z', f => { frontier(f).series.push({ x: 2026, y: 5000 }); return f; });
  const page = pageOf(feed);
  const release = await fetchPerformancePage(pageFetcher(page.html));
  assert.equal(release.origin, 'page');
  assert.equal(release.feed.generatedAt, '2026-11-30T17:25:52.549Z');
  assert.equal(release.provenance.sha256, createHash('sha256').update(page.text).digest('hex'));
  assert.equal(release.provenance.providerCommit, undefined);
  assert.equal(frontier(release.feed).series.at(-1).y, 5000);
});

test('the page must declare the snapshot path and carry a valid export', async () => {
  const run = html => fetchPerformancePage(pageFetcher(html));
  await assert.rejects(run(feedPage(exportOf('2026-11-30T00:00:00.000Z'), 'other.json').html));
  await assert.rejects(run(pageOf(exportOf('2026-11-30T00:00:00.000Z'), { bytes: 3 }).html));
  await assert.rejects(run(pageOf(exportOf('2026-11-30T00:00:00.000Z', f => { frontier(f).series = []; return f; })).html), /neuron/i);
  await assert.rejects(run(pageOf(exportOf('2026-11-30T00:00:00.000Z', f => { frontier(f).seriesScale = 'linear'; return f; })).html));
  await assert.rejects(run(pageOf(exportOf('2026-11-30T00:00:00.000Z', f => { f.schemaVersion = 2; return f; })).html));
  await assert.rejects(run(pageOf(exportOf('2026-11-30T00:00:00.000Z', f => { f.area = { key: 'other', label: 'Other' }; return f; })).html));
});

test('an export over 1 MiB is refused', () => {
  const big = exportOf('2026-11-30T00:00:00.000Z', f => { f.methodology.intro = 'x'.repeat(1_048_577); return f; });
  assert.throws(() => parsePerformanceText(JSON.stringify(big)), /1 MiB/);
  parsePerformanceText(JSON.stringify(committedFile));
});

test('the committed snapshot is a valid release with its provider commit', () => {
  assert.equal(committed.origin, 'committed');
  assert.equal(committed.provenance.providerCommit, provenance.providerCommit);
  assert.equal(committed.feed.generatedAt, committedFile.generatedAt);
});

test('a view from the API is checked again with the site schema', async () => {
  const release = await fetchPerformancePage(pageFetcher(pageOf(exportOf('2026-11-30T17:25:52.549Z')).html));
  assert.equal(parsePerformanceView(JSON.parse(JSON.stringify(release))).feed.generatedAt, '2026-11-30T17:25:52.549Z');
  const bad = JSON.parse(JSON.stringify(release));
  bad.feed.schemaVersion = 2;
  assert.throws(() => parsePerformanceView(bad));
  const noSeries = JSON.parse(JSON.stringify(release));
  frontier(noSeries.feed).series = [];
  assert.throws(() => parsePerformanceView(noSeries));
  assert.throws(() => parsePerformanceView({ ...JSON.parse(JSON.stringify(release)), origin: 'elsewhere' }));
  assert.throws(() => parsePerformanceView({ ...JSON.parse(JSON.stringify(release)), provenance: { ...release.provenance, sha256: 'x' } }));
});

test('the API route answers with the release and no shared caching', async () => {
  const response = await performanceLatestResponse(async () => committed);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.equal(parsePerformanceView(await response.json()).origin, 'committed');
});

test('latest takes the newest valid release; the page wins a tie', async () => {
  const newer = pageOf(exportOf('2026-11-30T17:25:52.549Z'));
  const older = pageOf(exportOf('2026-08-01T00:00:00.000Z'));
  const same = pageOf(exportOf(committedFile.generatedAt));
  assert.equal((await fetchLatestPerformanceRelease(committed, pageFetcher(newer.html))).origin, 'page');
  assert.equal((await fetchLatestPerformanceRelease(committed, pageFetcher(older.html))).origin, 'committed');
  assert.equal((await fetchLatestPerformanceRelease(committed, pageFetcher(same.html))).origin, 'page');
});

test('a failed or invalid page throws, so a cache keeps its earlier entry; the reader still serves the committed snapshot', async () => {
  const broken = pageOf(exportOf('2026-11-30T17:25:52.549Z', f => { frontier(f).series = []; return f; }));
  const quiet = async run => { const warn = console.warn; console.warn = () => {}; try { return await run(); } finally { console.warn = warn; } };
  await quiet(async () => {
    await assert.rejects(fetchLatestPerformanceRelease(committed, gone));
    await assert.rejects(fetchLatestPerformanceRelease(committed, pageFetcher(broken.html)));
    await assert.rejects(fetchLatestPerformanceRelease(committed, async () => new Response('{}', { status: 503 })));
    const read = retainingPerformanceReader(() => fetchLatestPerformanceRelease(committed, gone), committed);
    assert.equal((await read()).origin, 'committed');
  });
});

test('a failed reload keeps the newest release seen and never goes older', async () => {
  const release = origin => ({ ...committed, origin, feed: { ...committed.feed, generatedAt: origin === 'page' ? '2026-11-30T17:25:52.549Z' : '2026-09-09T19:06:18.064Z' } });
  const newest = release('page');
  const loads = [async () => newest, async () => { throw new Error('down'); }, async () => release('committed')];
  const read = retainingPerformanceReader(() => loads.shift()(), committed);
  assert.equal((await read()).origin, 'page');
  assert.equal((await read()).origin, 'page');
  assert.equal((await read()).origin, 'page');
});

test('provenance of a page release shows no provider commit link', async () => {
  const release = await fetchPerformancePage(pageFetcher(pageOf(exportOf('2026-11-30T17:25:52.549Z')).html));
  const cleanup = await mount(React.createElement(PerformanceCurves, { data: selectPerformance(release.feed), provenance: release.provenance }));
  try {
    const details = document.querySelector('details.pc-provenance');
    assert.ok(details);
    assert.match(details.textContent, /refreshed through a published feed page/);
    assert.doesNotMatch(details.textContent, /Provider revision/);
    assert.match(details.textContent, new RegExp(release.provenance.sha256));
  } finally { cleanup(); }
});

test('provenance of the committed snapshot keeps its provider revision link', async () => {
  const cleanup = await mount(React.createElement(PerformanceCurves, { data: selectPerformance(committed.feed), provenance: committed.provenance }));
  try {
    const details = document.querySelector('details.pc-provenance');
    assert.match(details.textContent, /Archived PL R&D source snapshot/);
    assert.match(details.textContent, new RegExp('Provider revision ' + provenance.providerCommit));
  } finally { cleanup(); }
});

const json = body => new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });
const withVintage = (view, y) => {
  const copy = JSON.parse(JSON.stringify(view));
  const point = copy.feed.records.find(r => r.instrument === 'idea_vintage').series.at(-1);
  Object.assign(point, { y, lo: Math.min(point.lo, y), hi: Math.max(point.hi, y) });
  return copy;
};
const lastVintage = view => view.feed.records.find(r => r.instrument === 'idea_vintage').series.at(-1).y;

test('the provider adopts a newer release, and keeps the committed one for older, invalid or failed answers', async () => {
  const marker = 17;
  const newer = withVintage({ ...JSON.parse(JSON.stringify(committed)), origin: 'page', feed: { ...structuredClone(committed.feed), generatedAt: '2026-11-30T17:25:52.549Z' } }, marker);
  const older = withVintage({ ...JSON.parse(JSON.stringify(committed)), origin: 'page', feed: { ...structuredClone(committed.feed), generatedAt: '2026-01-01T00:00:00.000Z' } }, marker);
  const invalid = JSON.parse(JSON.stringify(newer));
  invalid.feed.schemaVersion = 2;
  assert.equal(lastVintage(newer), marker);
  const seen = async answer => {
    let value;
    const Probe = () => { value = usePerformanceView(); return null; };
    const saved = globalThis.fetch;
    globalThis.fetch = async () => answer();
    const cleanup = await mount(React.createElement(Probe));
    try { await settle(); return value.origin + ':' + lastVintage(value); } finally { await cleanup(); globalThis.fetch = saved; }
  };
  const base = 'committed:' + lastVintage(committed);
  assert.equal(await seen(() => json(newer)), 'page:' + marker);
  assert.equal(await seen(() => json(older)), base);
  assert.equal(await seen(() => json(invalid)), base);
  assert.equal(await seen(() => new Response('{}', { status: 503 })), base);
  assert.equal(await seen(() => { throw new Error('offline'); }), base);
});

test('the provided curves card shows the page release provenance after the fetch', async () => {
  const release = await fetchPerformancePage(pageFetcher(pageOf(exportOf('2026-11-30T17:25:52.549Z')).html));
  const saved = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify(release), { headers: { 'content-type': 'application/json' } });
  const cleanup = await mount(React.createElement(ProvidedPerformanceCurves));
  try {
    await settle();
    const text = document.querySelector('details.pc-provenance').textContent;
    assert.match(text, new RegExp(release.provenance.sha256));
    assert.doesNotMatch(text, /Provider revision/);
  } finally { await cleanup(); globalThis.fetch = saved; }
});

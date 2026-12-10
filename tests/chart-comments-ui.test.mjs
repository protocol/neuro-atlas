import assert from 'node:assert/strict';
import test from 'node:test';
import React, {act} from 'react';
import { readFileSync } from 'node:fs';
import { GoogleTrends } from '../src/components/google-trends.tsx';
import { PaceReadings } from '../src/components/pace-readings.tsx';
import { PerformanceCurves } from '../src/components/performance-curves.tsx';
import { MetricsSection } from '../src/components/sections/metrics-section.tsx';
import { FIELD_VELOCITY_GRAPHS } from '../src/data/field-velocity-links.ts';
import { parseFeed } from '../src/lib/field-velocity/schema.ts';
import { selectPace, selectPerformance } from '../src/lib/field-velocity/performance.ts';
import { click, mount, settle } from './modal-helpers.mjs';

const slug = 'neurotech-search-terms';
const overview = {enabled:true, charts:{[slug]:{count:4,people:['Sam','Maya','Lukas','Drew']}}};
const feed = parseFeed(JSON.parse(readFileSync('src/data/field-velocity/neurotech.snapshot.json', 'utf8')));
const provenance = JSON.parse(readFileSync('src/data/field-velocity/neurotech.snapshot.json.provenance.json', 'utf8'));
const root = () => React.createElement(MetricsSection, {
  performance: React.createElement(PaceReadings, {flat:true, data:selectPace(feed)}),
  references: {recording:React.createElement(PerformanceCurves, {flat:true,data:selectPerformance(feed),provenance,selection:['simultaneously-recorded-neurons']})},
  engagementPreview: React.createElement(GoogleTrends, {flat:true, selection:['neurotech']}),
});

async function withCatalog(t, flag, verify) {
  const original = globalThis.fetch;
  const resizeObserver = globalThis.ResizeObserver;
  globalThis.ResizeObserver = class { observe() {} disconnect() {} };
  const previous = process.env.NEXT_PUBLIC_ATLAS_COMMENTS;
  process.env.NEXT_PUBLIC_ATLAS_COMMENTS = flag;
  const calls = [];
  const delayed = Promise.withResolvers();
  let overviewRequests = 0;
  globalThis.fetch = (url, init) => {
    const path = String(url);
    if (!path.includes('/api/comments')) return Promise.reject(new Error('Not used by the comments test'));
    calls.push({path, credentials:init.credentials});
    if (path.endsWith('/overview')) return Promise.resolve(++overviewRequests === 1 ? Response.json(overview) : Response.json({error:'unavailable'}, {status:503}));
    if (init.method === 'DELETE') return Promise.resolve(new Response(null, {status:204}));
    return delayed.promise.then(body => Response.json(body));
  };
  t.after(() => {
    globalThis.fetch = original;
    globalThis.ResizeObserver = resizeObserver;
    if (previous === undefined) delete process.env.NEXT_PUBLIC_ATLAS_COMMENTS;
    else process.env.NEXT_PUBLIC_ATLAS_COMMENTS = previous;
  });
  const cleanup = await mount(root(), '', window => { window.confirm = () => true; });
  try { await verify(calls, delayed); }
  finally { await cleanup(); }
}

test('overview badge uses one public metadata request and opens the exact existing chart dialog', async t => {
  await withCatalog(t, 'true', async calls => {
    const badge = document.querySelector(`[data-chart-comments-availability="${slug}"]`);
    assert.ok(badge, 'Trends chart has a comment-availability box');
    assert.equal(badge.getAttribute('aria-label'), '4 comments on Neurotech search terms');
    assert.equal(badge.querySelectorAll('.atlas-comment-avatar').length, 3);
    assert.ok(document.querySelector('[data-chart-comments-availability="latency-compression"][aria-label^="0 comments"]'));
    assert.deepEqual([...document.querySelectorAll('[data-chart-comments-availability]')].map(el => el.dataset.chartCommentsAvailability).sort(), FIELD_VELOCITY_GRAPHS.map(graph => graph.slug).sort());
    assert.deepEqual(calls.map(c => [c.path.split('/api')[1], c.credentials]), [['/comments/overview', 'omit']]);
    badge.focus();
    await click(badge);
    assert.equal(window.location.hash, `#${slug}`);
    assert.match(document.querySelector('dialog[open] h2').textContent, /Neurotech search terms/);
  });
});

test('the pop-out comments column is already present while its thread request is pending', async t => {
  await withCatalog(t, 'true', async (_calls, delayed) => {
    await click(document.querySelector('[data-trends-card="neurotech"] button.pc-trigger'));
    const dialog = document.querySelector('dialog[open]');
    assert.match(dialog.querySelector('h2').textContent, /Neurotech search terms/);
    const panel = dialog.querySelector('[data-chart-comments="panel"]');
    assert.ok(panel, 'opening the pop-out mounts chart and rail before the network responds');
    assert.match(panel.textContent, /Loading comments/);
    assert.equal(panel.querySelector('[data-comments-sign-in]'), null);
    await act(async () => delayed.resolve({enabled:true,signedIn:false,teaser:overview.charts[slug]}));
    assert.ok(panel === dialog.querySelector('[data-chart-comments="panel"]'), 'loading does not replace the column');
    assert.ok(panel.querySelector('[data-comments-sign-in]'));
  });
});

test('feature-off catalog and pop-out neither render nor fetch comments', async t => {
  await withCatalog(t, 'false', async calls => {
    assert.equal(document.querySelector('[data-chart-comments-availability]'), null);
    await click(document.querySelector('[data-trends-card="neurotech"] button.pc-trigger'));
    assert.ok(document.querySelector('dialog[open]'));
    assert.equal(document.querySelector('.pc-modal-split'), null);
    assert.deepEqual(calls, []);
  });
});

test('a temporary overview refresh error retains the comment badge and its focus return', async t => {
  await withCatalog(t, 'true', async (calls, delayed) => {
    const badge = document.querySelector(`[data-chart-comments-availability="${slug}"]`);
    badge.focus();
    await click(badge);
    await act(async () => delayed.resolve({enabled:true,signedIn:true,viewer:'Local fixture',canModerate:false,comments:[{
      id:'fixture', author:'Local fixture', mine:true, body:'QA fixture only', createdAt:'2026-12-10T00:00:00Z', replies:[],
      reactions:Object.fromEntries(['agree','question','love'].map(key => [key,{count:0,mine:false}])),
    }]}));
    await click(document.querySelector('dialog[open] .atlas-comment-link.is-danger'));
    assert.equal(calls.filter(c => c.path.endsWith('/overview')).length, 2);
    assert.ok(badge.isConnected, 'a refresh failure must not detach the existing badge');
    await click(document.querySelector('dialog[open] .pc-modal-close'));
    for (let i = 0; i < 20 && document.querySelector('dialog[open]'); i++) await settle();
    assert.ok(document.activeElement === badge, 'closing returns to the exact badge');
  });
});

test('a server-disabled response leaves the pop-out in its chart-only layout', async t => {
  await withCatalog(t, 'true', async (_calls, delayed) => {
    await click(document.querySelector('[data-trends-card="neurotech"] button.pc-trigger'));
    await act(async () => delayed.resolve({enabled:false}));
    assert.ok(document.querySelector('dialog[open]'));
    assert.ok(!document.querySelector('dialog[open] [data-chart-comments="panel"]'), 'explicit disable removes the loading rail');
  });
});

for (const canModerate of [false,true]) test(canModerate ? 'moderators see Remove, not Edit, on others’ comments' : 'ordinary readers have no edit or removal control on others’ comments', async t => {
  await withCatalog(t, 'true', async (_calls, delayed) => {
    await click(document.querySelector('[data-trends-card="neurotech"] button.pc-trigger'));
    await act(async () => delayed.resolve({enabled:true,signedIn:true,viewer:'Local fixture',canModerate,comments:[{
      id:'other-fixture', author:'Another reader', mine:false, body:'QA fixture only', createdAt:'2026-12-10T00:00:00Z', replies:[],
      reactions:Object.fromEntries(['agree','question','love'].map(key => [key,{count:0,mine:false}])),
    }]}));
    const buttons=[...document.querySelectorAll('[data-comment-id="other-fixture"] button')].map(b=>b.textContent);
    assert.equal(buttons.includes('Remove'),canModerate);
    assert.ok(!buttons.includes('Edit') && !buttons.includes('Delete'));
  });
});

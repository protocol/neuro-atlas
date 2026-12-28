import assert from 'node:assert/strict';
import test from 'node:test';
import React, {act} from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { FieldVelocityGraphDetail } from '../src/components/field-velocity-graph.tsx';
import { GoogleTrends } from '../src/components/google-trends.tsx';
import { PaceReadings } from '../src/components/pace-readings.tsx';
import { PerformanceCurves } from '../src/components/performance-curves.tsx';
import { MetricsSection } from '../src/components/sections/metrics-section.tsx';
import { FIELD_VELOCITY_GRAPHS, fieldVelocityGraph } from '../src/data/field-velocity-links.ts';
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

const deepPage = () => React.createElement(FieldVelocityGraphDetail, {
  entry: fieldVelocityGraph('latency-compression'),
  pageHeading: React.createElement('h1', null, 'Latency compression'),
});

async function withCatalog(t, flag, verify, { page = root, firstOverview = overview } = {}) {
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
    if (path.endsWith('/overview')) return ++overviewRequests === 1
      ? Promise.resolve(firstOverview).then(body => Response.json(body))
      : Promise.resolve(Response.json({error:'unavailable'}, {status:503}));
    if (init.method === 'DELETE') return Promise.resolve(new Response(null, {status:204}));
    return delayed.promise.then(body => body instanceof Response ? body : Response.json(body));
  };
  t.after(() => {
    globalThis.fetch = original;
    globalThis.ResizeObserver = resizeObserver;
    if (previous === undefined) delete process.env.NEXT_PUBLIC_ATLAS_COMMENTS;
    else process.env.NEXT_PUBLIC_ATLAS_COMMENTS = previous;
  });
  const cleanup = await mount(page(), '', window => { window.confirm = () => true; });
  try { await verify(calls, delayed); }
  finally { await cleanup(); }
}

test('enabled overview and deep pages ship their comment controls in HTML without fetching private data', () => {
  const previous = process.env.NEXT_PUBLIC_ATLAS_COMMENTS;
  process.env.NEXT_PUBLIC_ATLAS_COMMENTS = 'true';
  try {
    const catalog = renderToStaticMarkup(root());
    const detail = renderToStaticMarkup(deepPage());
    assert.ok(catalog.includes(`data-chart-comments-availability="${slug}"`), 'overview Comments must exist before hydration');
    assert.ok(detail.includes('data-chart-comments-trigger'), 'deep-page Comments must exist before hydration');
    assert.ok(!detail.includes('data-comments-sign-in'), 'no viewer-specific state in the initial HTML');
  } finally {
    if (previous === undefined) delete process.env.NEXT_PUBLIC_ATLAS_COMMENTS;
    else process.env.NEXT_PUBLIC_ATLAS_COMMENTS = previous;
  }
});

test('an overview badge opens the pop-out before the overview count arrives', async t => {
  const summary = Promise.withResolvers();
  await withCatalog(t, 'true', async (calls, thread) => {
    const badge = document.querySelector(`[data-chart-comments-availability="${slug}"]`);
    assert.ok(badge, 'the badge exists while count data is pending');
    assert.equal(badge.getAttribute('aria-label'), 'Comments on Neurotech search terms');
    assert.ok(!badge.textContent.includes('0'), 'unknown is not zero');
    await click(badge);
    const panel = document.querySelector('dialog[open] [data-chart-comments="panel"]');
    assert.ok(panel, 'the badge opens the chart discussion without waiting for the overview API');
    assert.match(panel.textContent, /Loading comments/);
    assert.equal(calls.filter(c => c.path.endsWith(`?chart=${slug}`)).length, 1);
    await act(async () => summary.resolve(overview));
    assert.ok(badge.isConnected);
    assert.equal(badge.getAttribute('aria-label'), '4 comments on Neurotech search terms');
    await act(async () => thread.resolve({enabled:true,signedIn:false,teaser:overview.charts[slug]}));
    assert.ok(panel.querySelector('[data-comments-sign-in]'));
  }, { firstOverview: summary.promise });
});

test('the deep-page button opens a loading drawer and stays the same button when the count arrives', async t => {
  await withCatalog(t, 'true', async (calls, delayed) => {
    const button = document.querySelector('[data-chart-comments-trigger]');
    assert.ok(button, 'the deep-page button does not wait for the thread');
    assert.equal(button.getAttribute('aria-label'), 'Comments on Latency compression');
    assert.ok(!button.textContent.includes('0'), 'the pending count is not shown as zero');
    await click(button);
    const drawer = document.querySelector('[data-chart-comments="drawer"]');
    assert.equal(drawer.getAttribute('aria-hidden'), 'false');
    assert.match(drawer.textContent, /Loading comments/);
    assert.ok(document.activeElement === drawer.querySelector('.atlas-comments-close'));
    await act(async () => delayed.resolve({enabled:true,signedIn:false,teaser:{count:0,people:[]}}));
    assert.ok(button === document.querySelector('[data-chart-comments-trigger]'));
    assert.equal(button.getAttribute('aria-label'), '0 comments on Latency compression');
    assert.ok(drawer.querySelector('[data-comments-sign-in]'));
    assert.equal(calls.filter(c => c.path.endsWith('?chart=latency-compression')).length, 1, 'opening must not duplicate the in-flight request');
    await click(drawer.querySelector('.atlas-comments-close'));
    assert.ok(document.activeElement === button);
  }, { page: deepPage });
});

test('a temporary thread failure leaves the open drawer usable and retries explicitly', async t => {
  await withCatalog(t, 'true', async (calls, delayed) => {
    const button = document.querySelector('[data-chart-comments-trigger]');
    await click(button);
    await act(async () => delayed.resolve(Response.json({error:'unavailable'}, {status:503})));
    const drawer = document.querySelector('[data-chart-comments="drawer"]');
    assert.equal(drawer.getAttribute('aria-hidden'), 'false');
    assert.match(drawer.textContent, /Comments couldn’t load/);
    assert.ok(!drawer.querySelector('[data-comments-sign-in]'));
    const previous = globalThis.fetch;
    let retried = false;
    globalThis.fetch = (url, init) => {
      if (!String(url).endsWith('?chart=latency-compression')) return previous(url, init);
      retried = true;
      assert.equal(init.cache, 'no-store');
      return Promise.resolve(Response.json({enabled:true,signedIn:false,teaser:{count:2,people:['Fixture']}}));
    };
    const retry = [...drawer.querySelectorAll('button')].find(el => el.textContent === 'Try again');
    retry.focus();
    try { await click(retry); }
    finally { globalThis.fetch = previous; }
    assert.equal(calls.filter(c => c.path.endsWith('?chart=latency-compression')).length, 1);
    assert.ok(retried);
    assert.equal(button.getAttribute('aria-label'), '2 comments on Latency compression');
    assert.ok(drawer.querySelector('[data-comments-sign-in]'));
    assert.ok(document.activeElement === drawer.querySelector('.atlas-comments-close'), 'retry preserves keyboard focus within the drawer');
  }, { page: deepPage });
});

test('signed-out chart readers get Google and GitHub first, then email, in one path', async t => {
  await withCatalog(t, 'true', async (_calls, delayed) => {
    await click(document.querySelector('[data-chart-comments-trigger]'));
    await act(async () => delayed.resolve({enabled:true,signedIn:false,teaser:{count:0,people:[]}}));
    const gate = document.querySelector('[data-comments-gate]');
    assert.match(gate.querySelector('p').textContent, /LabOS is the Protocol Labs network’s member platform/);
    assert.match(gate.querySelector('p').textContent, /Your name is shown with your comments/);
    const buttons = [...gate.querySelectorAll('button')];
    assert.deepEqual(buttons.map(button => button.textContent), ['Continue with Google', 'Continue with GitHub', 'Continue with email'], 'one path: providers first, then email, no separate sign-up');
    assert.equal(gate.querySelectorAll('input').length, 1, 'only the email field');
    assert.match(gate.querySelector('.atlas-labos-terms').textContent, /By continuing, you agree to the Protocol Labs Terms of Service and Privacy Policy/);
    const opened = [];
    window.open = url => { opened.push(url); return {}; };
    await click(buttons[0]);
    const base = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
    assert.equal(opened.length, 1);
    assert.ok(opened[0].startsWith(`${base}/api/labos/start?provider=google&agreed=1&return=`), opened[0]);
  }, { page: deepPage });
});

test('an explicit server disable leaves an already-open drawer dismissible, then hides the control', async t => {
  await withCatalog(t, 'true', async (_calls, delayed) => {
    await click(document.querySelector('[data-chart-comments-trigger]'));
    await act(async () => delayed.resolve({enabled:false}));
    const drawer = document.querySelector('[data-chart-comments="drawer"]');
    assert.match(drawer.textContent, /Comments are turned off/);
    assert.ok(!drawer.querySelector('[data-comments-sign-in]'));
    await click(drawer.querySelector('.atlas-comments-close'));
    assert.equal(document.querySelector('[data-chart-comments-trigger]'), null);
    assert.ok(document.activeElement?.matches('[data-graph-view-tab][aria-selected="true"]'));
  }, { page: deepPage });
});

test('a disabled response moves focus from the disappearing deep button to the chart toolbar', async t => {
  await withCatalog(t, 'true', async (_calls, delayed) => {
    document.querySelector('[data-chart-comments-trigger]').focus();
    await act(async () => delayed.resolve({enabled:false}));
    assert.equal(document.querySelector('[data-chart-comments-trigger]'), null);
    assert.ok(document.activeElement?.matches('[data-graph-view-tab][aria-selected="true"]'));
  }, { page: deepPage });
});

test('closing a pop-out after its pending comment badge is removed focuses the same chart’s expand button', async t => {
  const summary = Promise.withResolvers();
  await withCatalog(t, 'true', async (_calls, delayed) => {
    const badge = document.querySelector(`[data-chart-comments-availability="${slug}"]`);
    badge.focus();
    await click(badge);
    await act(async () => { summary.resolve({enabled:false}); delayed.resolve({enabled:false}); });
    assert.ok(!badge.isConnected);
    await click(document.querySelector('dialog[open] .pc-modal-close'));
    for (let i = 0; i < 20 && document.querySelector('dialog[open]'); i++) await settle();
    assert.ok(document.activeElement === document.querySelector('[data-trends-card="neurotech"] button.pc-trigger'));
  }, { firstOverview: summary.promise });
});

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

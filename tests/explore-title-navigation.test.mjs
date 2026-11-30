import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { readFileSync } from 'node:fs';
import { DraftChartPanel } from '../src/components/draft-chart-panel.tsx';
import { PerformanceCurves } from '../src/components/performance-curves.tsx';
import { GoogleTrends } from '../src/components/google-trends.tsx';
import { PublicationCharts } from '../src/components/publication-charts.tsx';
import { syntheticPublicationSnapshot, syntheticMatchedGrowth } from './fixtures/publication-synthetic.mjs';
import { selectPerformance } from '../src/lib/field-velocity/performance.ts';
import { FieldVelocityRoutes } from '../src/components/field-velocity-routes.tsx';
import { METRIC_CHART_EVIDENCE } from '../src/data/metric-chart-visibility.ts';
import { atlasBasePath } from '../src/lib/atlas-path.ts';
import { claimGraphOrigin } from '../src/lib/field-velocity/overview-return.ts';
import { mount, click } from './modal-helpers.mjs';
globalThis.React = React;
const slug = 'bci-information-transfer-over-time';
const anchor = 'metric-panel-bci-bitrate';
const overview = `${atlasBasePath}/field-velocity`;
const plot = Object.values(METRIC_CHART_EVIDENCE).flatMap(e => e.plots).find(p => p.id === 'bci-bitrate');
const selected = `review=a&review=b&utm_source=outside&token=private&chartHidden=${slug}:speech&chartModel=${slug}:fit,sensory`;
const title = () => document.querySelector('dialog h2 a');
const pointer = async (node, type, detail) => React.act(async () => node.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, detail, button: 0 })));

test('Explore title ignores one mouse click, opens the exact selected chart on double-click, and offers the same native keyboard link', async () => {
  const cleanup = await mount(React.createElement(FieldVelocityRoutes, null, React.createElement(DraftChartPanel, { plot, anchor })), '', win => {
    win.history.replaceState({ __NA: true, tree: ['retained'], atlasModalFrom: null }, '', `${overview}?${selected}#${slug}`);
  });
  try {
    const link = title();
    assert.ok(link, 'The actual modal heading is a keyboard-accessible chart link');
    assert.equal(link.textContent, plot.title);
    assert.equal(link.hasAttribute('target'), false, 'Same-tab native navigation');
    const expected = `${overview}/${slug}?review=a&review=b&chartHidden=${slug}%3Aspeech&chartModel=${slug}%3Afit%2Csensory`;
    assert.equal(link.getAttribute('href'), expected, 'The selected view, not the default or a social share');
    const navigations = [];
    document.addEventListener('click', event => {
      const target = event.target.closest('dialog h2 a');
      if (target && !event.defaultPrevented) {
        navigations.push(target.getAttribute('href'));
        event.preventDefault(); // Capture the native navigation boundary in JSDOM.
      }
    });
    const original = window.location.href;
    await pointer(link, 'click', 1);
    assert.deepEqual(navigations, []);
    assert.equal(window.location.href, original);
    assert.equal(window.history.state.atlasOverviewReturn, undefined, 'Single click has no history/capture side effect');
    await pointer(link, 'click', 2);
    await pointer(link, 'dblclick', 2);
    assert.deepEqual(navigations, [expected]);
    assert.equal(window.location.href, original, 'No premature history replacement before native navigation');
    assert.deepEqual(window.history.state.tree, ['retained']);
    assert.equal(window.history.state.atlasOverviewReturn.href, new URL(original).pathname + new URL(original).search + new URL(original).hash);
    await React.act(async () => link.click()); // Native keyboard activation produces detail=0.
    assert.deepEqual(navigations, [expected, expected]);
    window.history.pushState({}, '', expected);
    const origin = claimGraphOrigin(window);
    assert.equal(origin.href, new URL(original).pathname + new URL(original).search + new URL(original).hash);
    assert.equal(origin.anchor, anchor);
  } finally { await cleanup(); }
});


test('Explore title looks like its ordinary heading, not a single-click hyperlink', async () => {
  const cleanup = await mount(React.createElement('div', { className: 'performance-curves' },
    React.createElement(FieldVelocityRoutes, null, React.createElement(DraftChartPanel, { plot, anchor }))), '', win => {
    win.history.replaceState({}, '', `${overview}#${slug}`);
    const style = win.document.createElement('style');
    style.textContent = readFileSync('src/components/performance-curves.css', 'utf8') + '\n.pc-modal-header h2 { color: rgb(12, 12, 14); }';
    win.document.head.append(style);
  });
  try {
    const link = title();
    assert.ok(link?.getAttribute('href'), 'Keep native link semantics and keyboard access');
    const paint = getComputedStyle(link);
    assert.equal(paint.cursor, 'text', 'The title must not invite a one-click link action');
    assert.equal(paint.color, getComputedStyle(link.parentElement).color, 'Inherit ordinary heading color');
    assert.equal(paint.textDecorationLine || paint.textDecoration, 'none');
    assert.equal(link.getAttribute('tabindex'), null, 'Native keyboard focus remains available');
  } finally { await cleanup(); }
});

const feed = JSON.parse(readFileSync(new URL('../src/data/field-velocity/neurotech.snapshot.json', import.meta.url)));
const provenance = JSON.parse(readFileSync(new URL('../src/data/field-velocity/neurotech.snapshot.json.provenance.json', import.meta.url)));
const publication = { ...syntheticPublicationSnapshot(), matchedGrowth: syntheticMatchedGrowth() };
const families = [
  ['recording', 'simultaneous-neural-recordings', { recordingView: 'optical', chartHidden: 'simultaneous-neural-recordings:electrical' },
    () => React.createElement(PerformanceCurves, { data: selectPerformance(feed), provenance })],
  ['publication-output', 'neurotech-papers-per-year', { chartHidden: 'neurotech-papers-per-year:all-research,four-domain' },
    () => React.createElement(PublicationCharts, { snapshot: publication, allowTestFixture: true })],
  ['publication-growth', 'publication-growth-by-group', { chartBaseline: 'publication-growth-by-group:matched' },
    () => React.createElement(PublicationCharts, { snapshot: publication, allowTestFixture: true })],
  ['trends', 'neurotech-search-terms', { chartHidden: 'neurotech-search-terms:bci' },
    () => React.createElement(GoogleTrends)],
  ['neuron-reference', 'selected-published-connectomes-neuron-counts', { neuronRefs: 'mouse,macaque,human' },
    () => React.createElement(DraftChartPanel, { plot: Object.values(METRIC_CHART_EVIDENCE).flatMap(e => e.plots).find(p => p.id === 'largest-connectome-neurons'), anchor: 'metric-panel-largest-connectome-neurons' })],
  ['acquisition', 'estimated-acquisition-efficiency-voxels-per-dollar', { chartHidden: 'estimated-acquisition-efficiency-voxels-per-dollar:em', chartModel: 'estimated-acquisition-efficiency-voxels-per-dollar:fit', acquisitionMetric: 'dollars-per-voxel' },
    () => React.createElement(DraftChartPanel, { plot: Object.values(METRIC_CHART_EVIDENCE).flatMap(e => e.plots).find(p => p.id === 'acquisition-economics'), anchor: 'metric-panel-acquisition-economics' })],
];
for (const [family, chart, params, node] of families) test(`${family}: actual producer title opens its selected view without share attribution`, async () => {
  const query = new URLSearchParams(params).toString();
  const cleanup = await mount(React.createElement(FieldVelocityRoutes, null, node()), '', win => win.history.replaceState({ tree: ['retained'] }, '', `${overview}?${query}&utm_campaign=incoming#${chart}`));
  try {
    const link = title();
    assert.ok(link, family + ': modal title link');
    const destination = new URL(link.href);
    assert.equal(destination.pathname, `${overview}/${chart}`);
    assert.equal(destination.hash, '');
    assert.deepEqual([...destination.searchParams].sort(), [...new URLSearchParams(params)].sort());
    let activated = 0;
    document.addEventListener('click', event => {
      if (event.target === link && !event.defaultPrevented) { activated++; event.preventDefault(); }
    });
    await pointer(link, 'click', 1);
    assert.equal(activated, 0);
    await pointer(link, 'dblclick', 2);
    assert.equal(activated, 1);
    await React.act(async () => document.querySelector('dialog').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })));
    assert.equal(document.querySelector('dialog'), null, 'Escape still dismisses without navigating');
  } finally { await cleanup(); }
});

test('title href follows live control changes rather than its initial selected view', async () => {
  const cleanup = await mount(React.createElement(FieldVelocityRoutes, null, React.createElement(DraftChartPanel, { plot, anchor })), '', win => win.history.replaceState({ tree: ['retained'] }, '', `${overview}#${slug}`));
  try {
    assert.equal(new URL(title().href).search, '');
    const speech = document.querySelector('dialog button[data-exploration-series="Speech decoding"]');
    await click(speech);
    assert.equal(new URL(title().href).searchParams.get('chartHidden'), `${slug}:speech`);
    await click(speech);
    assert.equal(new URL(title().href).search, '');
  } finally { await cleanup(); }
});

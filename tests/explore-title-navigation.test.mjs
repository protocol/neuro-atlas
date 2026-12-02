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
const expand = () => document.querySelector('dialog a[data-open-deep-chart]');
const pointer = async (node, type, detail) => React.act(async () => node.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, detail, button: 0 })));

test('Explore offers an explicit one-click expand link to the exact selected deep page with native keyboard semantics', async () => {
  const cleanup = await mount(React.createElement(FieldVelocityRoutes, null, React.createElement(DraftChartPanel, { plot, anchor })), '', win => {
    win.history.replaceState({ __NA: true, tree: ['retained'], atlasModalFrom: null }, '', `${overview}?${selected}#${slug}`);
  });
  try {
    const link = expand();
    assert.ok(link, 'The actual modal header offers an explicit deep-page expand link');
    assert.equal(link.getAttribute('aria-label'), `Open deep page: ${plot.title}`);
    assert.ok(link.querySelector('[aria-hidden=true]'), 'Familiar expand icon is decorative inside the named link');
    assert.equal(link.hasAttribute('target'), false, 'Same-tab native navigation');
    const expected = `${overview}/${slug}?review=a&review=b&chartHidden=${slug}%3Aspeech&chartModel=${slug}%3Afit%2Csensory`;
    assert.equal(link.getAttribute('href'), expected, 'Current selection, not a default view or a social referral');
    const navigations = [];
    document.addEventListener('click', event => {
      const target = event.target.closest('dialog a[data-open-deep-chart]');
      if (target && !event.defaultPrevented) {
        navigations.push(target.getAttribute('href'));
        event.preventDefault();
      }
    });
    const original = window.location.href;
    await pointer(link, 'click', 1);
    assert.deepEqual(navigations, [expected], 'One ordinary pointer click is enough');
    assert.equal(window.location.href, original, 'No premature history replacement before native navigation');
    assert.deepEqual(window.history.state.tree, ['retained']);
    assert.equal(window.history.state.atlasOverviewReturn.href, new URL(original).pathname + new URL(original).search + new URL(original).hash);
    await React.act(async () => link.click());
    assert.deepEqual(navigations, [expected, expected], 'Native keyboard/assistive activation uses the same route');
    window.history.pushState({}, '', expected);
    const origin = claimGraphOrigin(window);
    assert.equal(origin.href, new URL(original).pathname + new URL(original).search + new URL(original).hash);
    assert.equal(origin.anchor, anchor);
  } finally { await cleanup(); }
});

test('Explore title is an ordinary noninteractive heading; neither single nor double click navigates or captures departure', async () => {
  const cleanup = await mount(React.createElement(FieldVelocityRoutes, null, React.createElement(DraftChartPanel, { plot, anchor })), '', win => win.history.replaceState({}, '', `${overview}#${slug}`));
  try {
    const heading = document.querySelector('dialog h2');
    assert.equal(heading.textContent, plot.title);
    assert.ok(heading.querySelector('a, button, [tabindex]') === null, 'No disguised header link or hidden shortcut');
    const original = window.location.href;
    await pointer(heading, 'click', 1);
    await pointer(heading, 'dblclick', 2);
    assert.equal(window.location.href, original);
    assert.equal(window.history.state.atlasOverviewReturn, undefined);
    assert.ok(document.querySelector('dialog[open]'));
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
  ['trends', 'neurotech-search-terms', { chartHidden: 'neurotech-search-terms:bci' }, () => React.createElement(GoogleTrends)],
  ['neuron-reference', 'selected-published-connectomes-neuron-counts', { neuronRefs: 'mouse,macaque,human' },
    () => React.createElement(DraftChartPanel, { plot: Object.values(METRIC_CHART_EVIDENCE).flatMap(e => e.plots).find(p => p.id === 'largest-connectome-neurons'), anchor: 'metric-panel-largest-connectome-neurons' })],
  ['acquisition', 'estimated-acquisition-efficiency-voxels-per-dollar', { chartHidden: 'estimated-acquisition-efficiency-voxels-per-dollar:em', chartModel: 'estimated-acquisition-efficiency-voxels-per-dollar:fit', acquisitionMetric: 'dollars-per-voxel' },
    () => React.createElement(DraftChartPanel, { plot: Object.values(METRIC_CHART_EVIDENCE).flatMap(e => e.plots).find(p => p.id === 'acquisition-economics'), anchor: 'metric-panel-acquisition-economics' })],
];
for (const [family, chart, params, node] of families) test(`${family}: explicit expand link opens its selected view without share attribution`, async () => {
  const query = new URLSearchParams(params).toString();
  const cleanup = await mount(React.createElement(FieldVelocityRoutes, null, node()), '', win => win.history.replaceState({ tree: ['retained'] }, '', `${overview}?${query}&utm_campaign=incoming#${chart}`));
  try {
    const link = expand();
    assert.ok(link, family + ': modal expand link');
    const destination = new URL(link.href);
    assert.equal(destination.pathname, `${overview}/${chart}`);
    assert.equal(destination.hash, '');
    assert.deepEqual([...destination.searchParams].sort(), [...new URLSearchParams(params)].sort());
    let activated = 0;
    document.addEventListener('click', event => { if (event.target === link && !event.defaultPrevented) { activated++; event.preventDefault(); } });
    await pointer(link, 'click', 1);
    assert.equal(activated, 1);
    await React.act(async () => document.querySelector('dialog').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })));
    assert.equal(document.querySelector('dialog'), null, 'Escape still dismisses without navigating');
  } finally { await cleanup(); }
});

test('expand href follows live control changes rather than its initial selected view', async () => {
  const cleanup = await mount(React.createElement(FieldVelocityRoutes, null, React.createElement(DraftChartPanel, { plot, anchor })), '', win => win.history.replaceState({ tree: ['retained'] }, '', `${overview}#${slug}`));
  try {
    assert.equal(new URL(expand().href).search, '');
    const speech = document.querySelector('dialog button[data-exploration-series="Speech decoding"]');
    await click(speech);
    assert.equal(new URL(expand().href).searchParams.get('chartHidden'), `${slug}:speech`);
    await click(speech);
    assert.equal(new URL(expand().href).search, '');
  } finally { await cleanup(); }
});

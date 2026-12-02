import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import { FIELD_VELOCITY_GRAPHS, fieldVelocityGraph, graphPath } from '../src/data/field-velocity-links.ts';
import { FieldVelocityRouteContext } from '../src/components/field-velocity-route-context.ts';
import { DraftChartsSection } from '../src/components/sections/draft-charts-section.tsx';
import { atlasPath } from '../src/lib/atlas-path.ts';
import { PaceReadings } from '../src/components/pace-readings.tsx';
import { PublicationCharts } from '../src/components/publication-charts.tsx';
const publications = JSON.parse(readFileSync(new URL('../src/data/publications/publication-charts.snapshot.json', import.meta.url)));
import { parseFeed } from '../src/lib/field-velocity/schema.ts';
import { selectPace } from '../src/lib/field-velocity/performance.ts';
const feed = parseFeed(JSON.parse(readFileSync(new URL('../src/data/field-velocity/neurotech.snapshot.json', import.meta.url))));

globalThis.React = React;
const h = React.createElement;
const origin = 'https://atlas.example';
const draftEntries = FIELD_VELOCITY_GRAPHS.filter(entry => ['draft', 'timeline'].includes(entry.graph.renderer));
function documentFor(node, current = origin + atlasPath('/field-velocity/citation-latency')) {
  return new JSDOM(renderToStaticMarkup(h(FieldVelocityRouteContext.Provider, { value: current }, node)));
}
function cardGraph(card) {
  const owner = card.querySelector('[data-draft-popout]') ?? card;
  return fieldVelocityGraph(owner.dataset.draftPopout ?? owner.dataset.performanceCard ?? `google-trends-${owner.dataset.trendsCard}`);
}

test('draft preview selection mounts only the requested real plot or timeline, including multi-panel siblings', () => {
  for (const entry of draftEntries) {
    const dom = documentFor(h(DraftChartsSection, { flat: true, selection: [entry.target] }));
    try {
      const cards = [...dom.window.document.querySelectorAll('article')];
      assert.deepEqual(cards.map(card => cardGraph(card)?.slug), [entry.slug], entry.slug);
      assert.ok(cards[0].querySelector('svg'), `${entry.slug} uses its actual preview`);
      assert.equal(dom.window.document.querySelectorAll('[hidden], dialog, [data-download-chart]').length, 0);
    } finally { dom.window.close(); }
  }
});


test('pace preview selection mounts citation latency without also mounting latency compression', () => {
  const dom = documentFor(h(PaceReadings, { data: selectPace(feed), flat: true, selection: ['idea_vintage'] }));
  try {
    const cards = [...dom.window.document.querySelectorAll('article')];
    assert.deepEqual(cards.map(card => cardGraph(card)?.slug), ['citation-latency']);
    assert.ok(cards[0].querySelector('svg'));
  } finally { dom.window.close(); }
});


test('publication preview selection mounts one requested chart without hidden sibling cards', () => {
  for (const entry of FIELD_VELOCITY_GRAPHS.filter(entry => entry.graph.renderer === 'publication')) {
    const dom = documentFor(h(PublicationCharts, { snapshot: publications, selection: [entry.target] }));
    try {
      const cards = [...dom.window.document.querySelectorAll('article')];
      assert.deepEqual(cards.map(card => cardGraph(card)?.slug), [entry.slug], entry.slug);
      assert.ok(cards[0].querySelector('svg'));
      assert.equal(dom.window.document.querySelectorAll('[hidden], dialog, [data-download-chart]').length, 0);
    } finally { dom.window.close(); }
  }
});


async function graphPage(entry) {
  const mod = await import('../src/app/field-velocity/[slug]/page.tsx');
  const Page = mod.default?.default ?? mod.default;
  return Page({ params: Promise.resolve({ slug: entry.slug }) });
}

test('all 25 deep pages render only same-registry-category peers as ordered real-chart native links', async () => {
  assert.equal(FIELD_VELOCITY_GRAPHS.length, 25, 'exercise every public page identity');
  for (const entry of FIELD_VELOCITY_GRAPHS) {
    const dom = documentFor(await graphPage(entry), origin + atlasPath(graphPath(entry)));
    try {
      const doc = dom.window.document;
      const rail = doc.querySelector('.graph-related .metric-chart-rail');
      assert.ok(rail, `${entry.slug}: replace the name list with the Explore-style rail`);
      const peers = FIELD_VELOCITY_GRAPHS.filter(peer => peer.graph.group === entry.graph.group && peer.slug !== entry.slug);
      const cards = [...rail.querySelectorAll('article')];
      assert.deepEqual(cards.map(card => cardGraph(card)?.slug), peers.map(peer => peer.slug), entry.slug);
      assert.equal(rail.querySelectorAll('[hidden], dialog, [data-download-chart], [data-graph-export-host]').length, 0, 'only previews mount');
      assert.equal(doc.querySelectorAll('[data-metric-card-body]').length, peers.length, 'do not hide a full catalog elsewhere');
      for (const [index, card] of cards.entries()) {
        assert.ok(card.querySelector('svg'), `${peers[index].slug}: real chart preview`);
        const links = [...card.querySelectorAll('a[data-graph-link]')];
        assert.ok(links.length > 0, `${peers[index].slug}: native page link`);
        for (const link of links) assert.equal(link.getAttribute('href'), atlasPath(graphPath(peers[index])));
        assert.equal(card.querySelectorAll('[aria-haspopup="dialog"]').length, 0, 'no modal triggers');
      }
      assert.equal(doc.querySelectorAll('.graph-related > ul').length, 0, 'remove the old text list');
    } finally { dom.window.close(); }
  }
});


test('server-rendered peer previews already expose native deep-page hrefs before route hydration', async () => {
  for (const entry of FIELD_VELOCITY_GRAPHS) {
    const dom = new JSDOM(renderToStaticMarkup(await graphPage(entry)));
    try {
      const rail = dom.window.document.querySelector('.graph-related .metric-chart-rail');
      const cards = [...rail.querySelectorAll('article')];
      for (const card of cards) {
        const peer = cardGraph(card);
        const link = card.querySelector('a[data-graph-link]');
        assert.ok(link, `${entry.slug} → ${peer.slug}: native SSR link`);
        assert.equal(link.getAttribute('href'), atlasPath(graphPath(peer)));
        assert.equal(card.querySelectorAll('[aria-haspopup="dialog"]').length, 0);
      }
    } finally { dom.window.close(); }
  }
});


test('related rail does not apply the removed name-list underline styling to chart previews', async () => {
  const entry = FIELD_VELOCITY_GRAPHS.find(entry => entry.graph.group === 0);
  const dom = documentFor(await graphPage(entry), origin + atlasPath(graphPath(entry)));
  try {
    const style = dom.window.document.createElement('style');
    style.textContent = readFileSync(new URL('../src/app/field-velocity/graph-page.css', import.meta.url), 'utf8');
    dom.window.document.head.append(style);
    const link = dom.window.document.querySelector('.graph-related .draft-popout-trigger');
    assert.ok(link);
    assert.notEqual(dom.window.getComputedStyle(link).textDecoration, 'underline', 'plot links retain catalog styling');
  } finally { dom.window.close(); }
});


test('peer navigation is untagged and cannot adopt chart state qualified for another source page', async () => {
  for (const entry of FIELD_VELOCITY_GRAPHS) {
    const params = new URLSearchParams({
      utm_source: 'shared-link', utm_campaign: 'old-campaign', token: 'private',
      chartHidden: 'neurotech-papers-per-year:neurotech',
      chartModel: 'bci-information-transfer-over-time:fit,sensory',
      chartBaseline: 'publication-growth-by-group:matched',
      acquisitionMetric: 'dollars-per-voxel', recordingView: 'optical',
      neuronRefs: 'mouse,macaque,human', brainScale: 'enabled', extrapolation: 'enabled',
    });
    params.append('review', 'first'); params.append('review', 'second');
    const current = `${origin}${atlasPath(graphPath(entry))}?${params}`;
    const dom = documentFor(await graphPage(entry), current);
    try {
      for (const card of dom.window.document.querySelectorAll('.graph-related article')) {
        const peer = cardGraph(card);
        for (const link of card.querySelectorAll('a[data-graph-link]')) {
          assert.equal(link.getAttribute('href'), atlasPath(graphPath(peer)) + '?review=first&review=second', `${entry.slug} → ${peer.slug}`);
        }
      }
    } finally { dom.window.close(); }
  }
});


function previewEvidence(card) {
  const body = card.querySelector('[data-metric-card-body]');
  const svg = body.querySelector('svg');
  assert.ok(svg, `${cardGraph(card)?.slug}: real SVG preview`);
  let markup = svg.outerHTML;
  // React's unique IDs differ between the overview and the deep-page tree.
  const ids = [...svg.querySelectorAll('[id]')].map(node => node.id);
  ids.forEach((id, index) => { markup = markup.replaceAll(id, `preview-id-${index}`); });
  markup = markup.replace(/_[Rr]_[A-Za-z0-9]+_/g, 'react-id');
  return {
    svg: markup,
    text: body.textContent.replace(/\s+/g, ' ').trim(),
    scope: card.querySelector('.metric-card-scope')?.textContent.replace(/\s+/g, ' ').trim(),
  };
}

test('every peer preview preserves the actual Explore SVG, labels, and source scope across all families', async () => {
  const page = await import('../src/app/field-velocity/page.tsx');
  const Overview = page.default?.default ?? page.default;
  const { AppRouterContext } = await import('next/dist/shared/lib/app-router-context.shared-runtime.js');
  const overview = documentFor(h(AppRouterContext.Provider, { value: {} }, h(Overview)), origin + atlasPath('/field-velocity'));
  try {
    const cards = [...overview.window.document.querySelectorAll('.metric-chart-rail article')];
    const expected = new Map(cards.map(card => [cardGraph(card).slug, previewEvidence(card)]));
    const inventory = JSON.parse(readFileSync(new URL('./fixtures/readable-atlas-urls.json', import.meta.url)));
    assert.deepEqual([...expected.keys()].sort(), inventory.map(([, slug]) => slug).sort(), 'independent 25-chart inventory');
    const exercised = new Set();
    for (const entry of FIELD_VELOCITY_GRAPHS) {
      const dom = documentFor(await graphPage(entry), origin + atlasPath(graphPath(entry)));
      try {
        for (const card of dom.window.document.querySelectorAll('.graph-related article')) {
          const slug = cardGraph(card).slug;
          assert.deepEqual(previewEvidence(card), expected.get(slug), `${entry.slug} → ${slug}`);
          exercised.add(slug);
        }
      } finally { dom.window.close(); }
    }
    assert.deepEqual([...exercised].sort(), [...expected.keys()].sort());
  } finally { overview.window.close(); }
});


test('mounted peer rails never register or mount full peer charts before a user export request', async () => {
  const { mount } = await import('./modal-helpers.mjs');
  const layout = await import('../src/app/field-velocity/layout.tsx');
  const Layout = layout.default?.default ?? layout.default;
  const { AppRouterContext } = await import('next/dist/shared/lib/app-router-context.shared-runtime.js');
  const { currentGraphExport } = await import('../src/lib/chart-export-api.ts');
  for (const entry of FIELD_VELOCITY_GRAPHS) {
    const cleanup = await mount(h(AppRouterContext.Provider, { value: {} }, h(Layout, null, await graphPage(entry))), '', win => {
      win.history.replaceState({}, '', atlasPath(graphPath(entry)));
    });
    try {
      assert.deepEqual(window.neuroAtlas.charts().filter(chart => chart.open).map(chart => chart.anchor), [entry.slug], entry.slug);
      assert.equal(currentGraphExport(), null, 'no unsolicited export request');
      assert.equal(document.querySelectorAll('dialog, [data-graph-export-host], [data-chart-export-host]').length, 0, 'no full peer hosts');
      assert.equal(document.querySelectorAll('.graph-related [data-download-chart], .graph-related table, .graph-related [data-draft-methodology]').length, 0);
    } finally { await cleanup(); }
  }
});

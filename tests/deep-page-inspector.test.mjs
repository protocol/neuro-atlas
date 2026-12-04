import assert from 'node:assert/strict';
import test from 'node:test';
import React, { act } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import { FieldVelocityGraphDetail } from '../src/components/field-velocity-graph.tsx';
import { fieldVelocityGraph } from '../src/data/field-velocity-links.ts';
import { mount, click, settle } from './modal-helpers.mjs';

globalThis.React = React;
const slug = 'latency-compression';
const detail = (id = slug) => React.createElement(FieldVelocityGraphDetail, {
  entry: fieldVelocityGraph(id), pageHeading: React.createElement('h1', null, fieldVelocityGraph(id).title),
});

test('dedicated page owns a B inspector beside the central chart, default Sources, without losing SSR evidence', async () => {
  const dom = new JSDOM(renderToStaticMarkup(detail()));
  try {
    assert.ok(dom.window.document.querySelector('[data-deep-inspector]'), 'Dedicated pages have the approved inspector');
    assert.equal(dom.window.document.querySelectorAll('[data-latency-pair]').length, 5, 'All scientific rows survive no-JS rendering');
    assert.equal(dom.window.document.querySelectorAll('[data-source-stage]').length, 10);
  } finally { dom.window.close(); }
  const cleanup = await mount(detail());
  try {
    await settle();
    const layout = document.querySelector('[data-deep-layout]');
    const inspector = layout.querySelector('[data-deep-inspector]');
    assert.ok(layout.querySelector('.graph-chart-column [data-chart-actions]'), 'Sharing actions remain central');
    assert.equal(layout.querySelectorAll('[data-chart-actions]').length, 1);
    assert.ok(inspector.textContent.includes('Sources & context'));
    const tabs = [...inspector.querySelectorAll('[role="tab"]')];
    assert.deepEqual(tabs.map(t => t.textContent), ['Sources', 'Method']);
    assert.deepEqual(tabs.map(t => t.getAttribute('aria-selected')), ['true', 'false']);
    assert.equal(inspector.querySelector('[data-evidence-pane="sources"]').hidden, false);
    assert.ok(inspector.querySelector('[data-evidence-pane="sources"] a[href]'), 'Actual source review is available');
    assert.ok(inspector.querySelector('[data-evidence-pane="method"]').textContent.includes('date-precision'));
    assert.equal(inspector.querySelector('table'), null);
    assert.equal(layout.querySelectorAll('[data-graph-data] [data-latency-pair]').length, 5);
    assert.equal(layout.querySelectorAll('[data-latency-pair]').length, 5, 'One original data table, not a cloned chart');
    assert.ok([...layout.querySelectorAll('[data-latency-pair]')].every(row => row.closest('[data-graph-data]')), 'Evidence is in its own disclosure after hydration');
  } finally { await cleanup(); }
});

const key = async (el, key) => act(async () => el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })));

test('evidence tabs use roving focus; hide/reopen preserves evidence nodes and returns focus', async () => {
  const cleanup = await mount(detail());
  try {
    const inspector = document.querySelector('[data-graph-inspector]');
    assert.ok(inspector, 'Stable primary inspector hook');
    assert.ok(document.querySelector('[data-graph-main] [data-chart-actions]'));
    const tabs = [...inspector.querySelectorAll('[data-inspector-tab]')];
    await act(async () => tabs[0].focus());
    await key(tabs[0], 'ArrowRight');
    assert.ok(document.activeElement === tabs[1]);
    assert.equal(tabs[1].getAttribute('aria-selected'), 'true');
    assert.equal(document.getElementById(tabs[1].getAttribute('aria-controls')).hidden, false);
    await key(tabs[1], 'End');
    assert.ok(document.activeElement === tabs[1]);
    await key(tabs[1], 'ArrowRight');
    assert.ok(document.activeElement === tabs[0]);
    await key(tabs[0], 'ArrowLeft');
    assert.ok(document.activeElement === tabs[1]);
    await key(tabs[1], 'Home');
    assert.ok(document.activeElement === tabs[0]);
    const source = inspector.querySelector('a');
    const hide = inspector.querySelector('button[aria-label="Hide sources panel"]');
    await click(hide);
    assert.equal(inspector.hidden, true);
    const reopen = document.querySelector('button[data-inspector-reopen]');
    assert.equal(reopen.hidden, false);
    assert.ok(document.activeElement === reopen);
    await click(reopen);
    assert.equal(inspector.hidden, false);
    assert.ok(document.activeElement === hide);
    assert.ok(inspector.querySelector('a') === source, 'Hide does not unmount evidence or reset native data controls');
    assert.equal(tabs[0].getAttribute('aria-selected'), 'true');
  } finally { await cleanup(); }
});

import { TRANSLATION_EVIDENCE } from '../src/lib/field-velocity/translation-evidence.ts';
import { BCI_BITRATE_ROWS } from '../src/data/bci-bitrate.ts';

test('BCI Sources cards disclose the actual source date and basis separately from the plotted year', async () => {
  const cleanup = await mount(detail('bci-information-transfer-over-time'));
  try {
    const sources = document.querySelector('[data-inspector-panel="sources"]');
    const bacher = BCI_BITRATE_ROWS.find(row => row.label === 'Bacher et al.');
    assert.notEqual(String(bacher.referenceYear), bacher.sourceDate, 'Exercise different graph-year and source-date identities');
    for (const row of BCI_BITRATE_ROWS.filter(row => row.sourceDate)) {
      const card = sources.querySelector(`[data-inspector-source="${row.id}"]`);
      assert.ok(card.textContent.includes(row.sourceDate), `${row.label}: exact source date is visible in Sources`);
      assert.ok(card.textContent.includes(row.sourceDateBasis), `${row.label}: source-date basis is visible in Sources`);
      assert.ok(!card.textContent.includes('source date below'), 'No dangling promise to a different, hidden tab');
    }
  } finally { await cleanup(); }
});

test('latency Sources exposes the five real date/source pairs plus review credit; full-width Data opens in one action', async () => {
  const cleanup = await mount(detail(), '', win => win.history.replaceState({}, '', '/field-velocity/latency-compression'));
  try {
    const sources = document.querySelector('[data-inspector-panel="sources"]');
    const cards = [...sources.querySelectorAll('[data-inspector-source]')];
    assert.equal(cards.length, TRANSLATION_EVIDENCE.intervals.length, 'Real direct pairs, not just aggregate credit');
    for (const pair of TRANSLATION_EVIDENCE.intervals) {
      const card = cards.find(c => c.dataset.inspectorSource === pair.id);
      for (const text of [pair.label, pair.report.date, pair.human.date]) assert.ok(card.textContent.includes(text), text);
      assert.deepEqual([...card.querySelectorAll('a')].map(a => a.href), [pair.report.url, pair.human.url]);
    }
    assert.ok(sources.querySelector(`a[href="${TRANSLATION_EVIDENCE.corpusUrl}"]`));
    assert.ok(sources.textContent.includes(TRANSLATION_EVIDENCE.checkedAt));
    const data = document.querySelector('[data-graph-data]');
    assert.equal(data.hidden, true);
    await click(document.querySelector('[data-graph-view-tab="data"]'));
    assert.equal(data.hidden, false);
    assert.equal(data.querySelectorAll('[data-graph-data-content] > details').length, 0, 'Data does not require a second disclosure action');
  } finally { await cleanup(); }
});

const move = async el => act(async () => el.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: 200, clientY: 180 })));

test('real latency hover/focus/pin routes exact source content to the inspector, Clear and first Escape preserve focus', async () => {
  const cleanup = await mount(detail());
  let escapes = 0;
  const onEscape = e => { if (e.key === 'Escape') escapes++; };
  document.addEventListener('keydown', onEscape);
  try {
    const panel = document.querySelector('[data-graph-inspector]');
    assert.equal(panel.querySelector('[data-inspector-point]'), null, 'No initial selection');
    const [a, b] = document.querySelectorAll('[data-graph-main] [data-curve-point]');
    await act(async () => a.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })));
    assert.equal(panel.querySelector('[data-inspector-point]'), null, 'Stationary entry is not a selection');
    await move(a);
    let point = panel.querySelector('[data-inspector-point]');
    assert.ok(point, 'The actual point content routes into the inspector instead of a body tooltip');
    assert.equal(document.querySelector('[role="tooltip"]'), null);
    assert.equal(a.getAttribute('aria-describedby'), point.id);
    assert.ok(point.textContent.includes(a.getAttribute('aria-label')));
    assert.equal(point.querySelector('a').href, TRANSLATION_EVIDENCE.intervals[0].report.url);
    await act(async () => b.focus());
    await move(a);
    assert.ok(point.textContent.includes(b.getAttribute('aria-label')), 'Keyboard focus wins');
    await act(async () => b.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    point = panel.querySelector('[data-inspector-point]');
    assert.equal(point.dataset.pinned, 'true');
    await move(a);
    assert.ok(point.textContent.includes(b.getAttribute('aria-label')), 'Pin survives hover travel');
    const link = point.querySelector('a');
    let followed = false;
    link.addEventListener('click', e => { e.preventDefault(); followed = true; });
    await act(async () => { link.focus(); link.click(); });
    assert.equal(followed, true);
    await click(point.querySelector('button[aria-label="Clear point selection"]'));
    assert.equal(panel.querySelector('[data-inspector-point]'), null);
    assert.ok(document.activeElement === b, 'Clear returns focus without reopening');
    await key(b, 'Enter');
    assert.ok(panel.querySelector('[data-inspector-point]'));
    await act(async () => {
      b.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      b.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    });
    assert.equal(panel.querySelector('[data-inspector-point]'), null);
    assert.equal(escapes, 1, 'Only first Escape belongs to point details');
  } finally { document.removeEventListener('keydown', onEscape); await cleanup(); }
});

test('filtering a pinned source away permanently clears it, even after returning to all tracks', async () => {
  const cleanup = await mount(detail());
  try {
    const a = document.querySelector('[data-graph-main] [data-curve-point]');
    await act(async () => a.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    assert.ok(document.querySelector('[data-inspector-point]'));
    const select = document.querySelector('[data-graph-main] select');
    await act(async () => { select.value = 'temporary-placement'; select.dispatchEvent(new Event('change', { bubbles: true })); });
    assert.equal(document.querySelector('[data-inspector-point]'), null);
    await act(async () => { select.value = ''; select.dispatchEvent(new Event('change', { bubbles: true })); });
    assert.equal(!!document.querySelector('[data-inspector-point]'), false, 'A dismissed/filtered source cannot silently resurrect');
  } finally { await cleanup(); }
});

for (const id of ['bci-information-transfer-over-time', 'implanted-bci-participants-over-time']) {
  test(`${id}: Sources contains every actual per-observation citation from its data table`, async () => {
    const cleanup = await mount(detail(id));
    try {
      const sources = document.querySelector('[data-inspector-panel="sources"]');
      const data = document.querySelector('[data-graph-data]');
      const citations = [...data.querySelectorAll('tbody a[href^="http"]')].map(a => a.href);
      assert.ok(citations.length > 0, 'Real source table has citations');
      const sourceLinks = new Set([...sources.querySelectorAll('a[href]')].map(a => a.href));
      for (const href of citations) assert.ok(sourceLinks.has(href), `Direct evidence missing from Sources: ${href}`);
      assert.ok(sources.querySelector('[data-inspector-source]'));
    } finally { await cleanup(); }
  });
}

test('application-event points expose their actual dates, stages, quote and source in the dedicated inspector', async () => {
  const cleanup = await mount(detail('selected-application-events'));
  try {
    const mark = document.querySelector('[data-graph-main] [data-source-event]');
    assert.equal(mark.getAttribute('tabindex'), '0', 'Timeline sources must be keyboard-reachable');
    const event = document.querySelector(`[data-draft-event="${mark.dataset.sourceEvent}"]`);
    const text = event.textContent;
    const href = event.querySelector('a').href;
    assert.ok(document.querySelector('[data-graph-data]').contains(event), 'The actual event evidence belongs in Data');
    assert.ok([...document.querySelectorAll('[data-inspector-panel="sources"] a')].some(a => a.href === href));
    await act(async () => mark.focus());
    const point = document.querySelector('[data-inspector-point]');
    assert.ok(point);
    assert.equal(point.querySelector('a').href, href);
    assert.ok(text.includes(point.querySelector('strong').textContent));
    assert.equal(point.querySelector('blockquote').textContent, event.querySelector('blockquote').textContent);
    await key(mark, ' ');
    assert.equal(point.dataset.pinned, 'true');
  } finally { await cleanup(); }
});

test('citation point details retain the shared source URLs, rather than leaving the inspector citation inert', async () => {
  const cleanup = await mount(detail('citation-latency'));
  try {
    const mark = document.querySelector('[data-graph-main] [data-curve-point]');
    await act(async () => mark.focus());
    const point = document.querySelector('[data-inspector-point]');
    assert.ok(point?.textContent.includes(mark.getAttribute('aria-label')));
    const links = [...point.querySelectorAll('a[href^="http"]')];
    assert.ok(links.length > 0, 'The shared source is actionable from the actual selected point');
    const sources = new Set([...document.querySelectorAll('[data-inspector-panel="sources"] a[href^="http"]')].map(a => a.href));
    for (const link of links) assert.ok(sources.has(link.href), 'Point citations come from the real source record');
  } finally { await cleanup(); }
});

for (const [id, selector] of [
  ['latency-compression', '[data-curve-point]'],
  ['selected-application-events', '[data-source-event]'],
  ['bci-information-transfer-over-time', '[data-source-observation]'],
  ['neurotech-search-terms', '[data-trend-point]'],
  ['neurotech-papers-per-year', '[data-publication-mark]'],
]) {
  test(`${id}: hiding a pinned inspector keeps evidence hidden rather than creating a floating popup`, async () => {
    const cleanup = await mount(detail(id));
    try {
      const panel = document.querySelector('[data-graph-inspector]');
      const mark = document.querySelector(`[data-graph-main] ${selector}`);
      await act(async () => mark.dispatchEvent(new MouseEvent('click', { bubbles: true })));
      assert.equal(panel.querySelector('[data-inspector-point]').dataset.pinned, 'true');
      await click(panel.querySelector('[aria-label="Hide sources panel"]'));
      assert.equal(panel.hidden, true);
      assert.equal(!!document.querySelector('body > [data-point-tooltip]'), false, 'Hiding source evidence must not float it over the chart');
      const reopen = document.querySelector('[data-inspector-reopen]');
      assert.ok(document.activeElement === reopen, 'Focus returns to the visible reopen action');
      await click(reopen);
      assert.equal(panel.hidden, false);
      assert.equal(panel.querySelector('[data-inspector-point]').dataset.pinned, 'true', 'Reopening retains the chosen observation');
      await key(panel.querySelector('[aria-label="Hide sources panel"]'), 'Escape');
      assert.equal(panel.querySelector('[data-inspector-point]'), null);
      assert.ok(document.activeElement === mark, 'Escape returns to the exact chosen observation');
    } finally { await cleanup(); }
  });
}

test('browser-driven view changes clear computed point labels; chart replacement and unmount cannot retain old selection', async () => {
  function Route() {
    const [slug, setSlug] = React.useState('publication-growth-by-group');
    const [visible, setVisible] = React.useState(true);
    return React.createElement(React.Fragment, null,
      React.createElement('button', { 'data-route-next': '', onClick: () => setSlug('neurotech-search-terms') }, 'Next'),
      React.createElement('button', { 'data-route-toggle': '', onClick: () => setVisible(v => !v) }, 'Mount'),
      visible && detail(slug));
  }
  const cleanup = await mount(React.createElement(Route), '', win => win.history.replaceState({}, '', '/field-velocity/publication-growth-by-group'));
  try {
    const mark = document.querySelector('[data-graph-main] [data-publication-mark][tabindex="0"]');
    await act(async () => mark.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    assert.ok(document.querySelector('[data-inspector-point]'));
    await act(async () => {
      window.history.replaceState({}, '', '/field-velocity/publication-growth-by-group?chartBaseline=publication-growth-by-group:matched');
      window.dispatchEvent(new Event('popstate'));
    });
    assert.equal(!!document.querySelector('[data-inspector-point]'), false, 'A computed source label cannot survive a different view');
    await act(async () => document.querySelector('[data-publication-mark][tabindex="0"]').dispatchEvent(new MouseEvent('click', { bubbles: true })));
    await click(document.querySelector('[data-route-next]'));
    assert.equal(!!document.querySelector('[data-inspector-point]'), false, 'A new chart starts empty');
    await act(async () => document.querySelector('[data-trend-point]').focus());
    assert.ok(document.querySelector('[data-inspector-point]'));
    await click(document.querySelector('[data-route-toggle]'));
    assert.equal(!!document.querySelector('[data-inspector-point]'), false);
    await click(document.querySelector('[data-route-toggle]'));
    assert.equal(!!document.querySelector('[data-inspector-point]'), false, 'A remount cannot revive the unmounted source');
  } finally { await cleanup(); }
});

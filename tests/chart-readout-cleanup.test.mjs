import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React, { act } from 'react';
import { PaceReadings } from '../src/components/pace-readings.tsx';
import { selectPace } from '../src/lib/field-velocity/performance.ts';
import { bundledCitationData } from '../src/lib/field-velocity/citation-latency-bundled.ts';
import { projectCitationRecord } from '../src/lib/field-velocity/citation-latency-feed.ts';
import { mount } from './modal-helpers.mjs';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import { DraftChartPlot } from '../src/components/draft-chart-plot.tsx';
import { METRIC_CHART_EVIDENCE } from '../src/data/metric-chart-visibility.ts';
import { DedicatedChartSupport } from '../src/components/chart-modal-slots.tsx';

globalThis.React = React;
const plots = Object.values(METRIC_CHART_EVIDENCE).flatMap(evidence => evidence.plots ?? []);

const mixedIds = ['tissue-cm3', 'largest-connectome-neurons', 'acquisition-rates', 'proofreading-effort', 'neuralink-cumulative', 'recording-hours', 'public-data-size', 'bci-bitrate'];
const meanings = [['≈', 'Approximate'], ['≥', 'At least'], ['>', 'Greater than']];
for (const id of mixedIds) test(`${id}: concise visible key replaces the loose list, with exact qualified values in its data table`, () => {
  const plot = plots.find(plot => plot.id === id);
  assert.ok(plot, `Expected affected chart ${id}`);
  const qualified = plot.points.filter(point => point.qualifier);
  const expectedKey = meanings.filter(([symbol]) => qualified.some(point => point.qualifier === symbol)).map(([symbol, label]) => `${symbol} ${label}`).join(' · ');
  for (const preview of [true, false]) {
    const dom = new JSDOM(renderToStaticMarkup(React.createElement(DraftChartPlot, { plot, preview })));
    try {
      const doc = dom.window.document;
      const key = doc.querySelector('[data-visible-qualifications]');
      if (preview) {
        assert.equal(key, null, 'Compact previews omit detached qualification prose; exact qualifiers stay in full charts');
        assert.equal(doc.querySelectorAll('[data-source-observation]').length, plot.points.length);
        continue;
      }
      assert.ok(key);
      assert.equal([...key.querySelectorAll('[data-qualification-symbol]')].map(entry => entry.textContent).join(''), expectedKey);
      assert.ok(!key.querySelector('[data-qualified-observation]'), 'No detached observation/value list below the plot');
      assert.ok(!key.closest('details, [hidden]'), 'The concise qualification key remains visible before inspection');

      if (!preview) for (const point of qualified) {
        const row = [...doc.querySelectorAll('tbody tr')].find(row => row.querySelector('th').textContent.startsWith(point.label));
        assert.ok(row, point.id);
        const value = plot.valueSignificantDigits ? Number(point.y.toPrecision(plot.valueSignificantDigits)) : point.y;
        assert.ok(row.querySelectorAll('td')[1].textContent.startsWith(point.qualifier), point.id);
        assert.ok(row.querySelectorAll('td')[1].textContent.includes(value.toLocaleString('en-US', { maximumFractionDigits: 12 })), point.id);
        if (point.sourceUrl) assert.ok([...row.querySelectorAll('a')].some(link => link.href === point.sourceUrl), point.id);
        else assert.ok(row.textContent.includes(point.sourceTitle), `${point.id}: retain the unverified source description without inventing a link`);
        assert.ok(row.querySelector('blockquote').textContent === point.quote, point.id);
        const mark = doc.querySelector(`[data-source-observation="${point.id}"]`);
        assert.ok(mark.getAttribute('aria-label').includes(point.qualifier), point.id);
      }
    } finally { dom.window.close(); }
  }
});
test('the compact qualification key opens the existing exact-value table without changing the chart URL', async () => {
  let scrolled;
  const cleanup = await mount(React.createElement(DraftChartPlot, { plot: plots.find(plot => plot.id === 'tissue-cm3') }), '', win => {
    win.HTMLElement.prototype.scrollIntoView = function () { scrolled = this; };
  });
  try {
    const before = window.location.href;
    const button = document.querySelector('[data-qualification-values]');
    assert.ok(button, 'Provide a direct route from the symbol key to the qualified values');
    const details = document.querySelector('.draft-plot-data');
    assert.equal(details.open, false);
    await act(async () => button.click());
    assert.equal(details.open, true);
    assert.ok(document.activeElement === details.querySelector('summary'));
    assert.ok(scrolled === details);
    assert.equal(window.location.href, before);
  } finally { await cleanup(); }
});

const feed = JSON.parse(readFileSync('src/data/field-velocity/neurotech.snapshot.json', 'utf8'));

test('qualification shortcut reveals the real dedicated Data tab, including after the inspector is hidden', async () => {
  const cleanup = await mount(React.createElement(DedicatedChartSupport, { heading: 'Tissue', title: 'Tissue', state: 'default' }, React.createElement(DraftChartPlot, { plot: plots.find(plot => plot.id === 'tissue-cm3') })), '', win => {
    win.HTMLElement.prototype.scrollIntoView = function () {};
  });
  try {
    const url = window.location.href;
    await act(async () => document.querySelector('[aria-label="Hide sources panel"]').click());
    assert.equal(document.querySelector('[data-deep-inspector]').hidden, true);
    await act(async () => document.querySelector('[data-qualification-values]').click());
    const panel = document.querySelector('[data-evidence-pane="data"]');
    assert.equal(document.querySelector('[data-deep-inspector]').hidden, false);
    assert.equal(panel.hidden, false);
    assert.equal(document.querySelector('[data-inspector-tab="data"]').getAttribute('aria-selected'), 'true');
    assert.ok(document.activeElement === panel);
    assert.ok(panel.querySelector('tbody tr'));
    assert.equal(window.location.href, url);
  } finally { await cleanup(); }
});

test('Citation latency omits the repeated methodology reading while preserving preview and every qualified source row', async () => {
  const source = projectCitationRecord(bundledCitationData, feed.records.find(record => record.instrument === 'idea_vintage'));
  const cleanup = await mount(React.createElement(PaceReadings, { data: selectPace(feed) }), '#citation-latency');
  try {
    const modal = document.querySelector('dialog[open]');
    assert.ok(modal);
    assert.ok(!modal.querySelector('.pc-reading'), 'Remove only the redundant latest-value paragraph');
    assert.equal(document.querySelector('[data-performance-card="idea_vintage"] .pc-coverage').textContent, source.value);
    assert.equal(modal.querySelectorAll('[data-curve-point]').length, source.series.length);
    for (const point of source.series) {
      const row = modal.querySelector(`[data-source-observation="idea_vintage:${point.x}"]`);
      assert.ok(row.textContent.includes(`${point.y} years`));
      assert.ok(row.textContent.includes(point.reliable === false ? 'Under-indexed' : 'Source observation'));
    }
    assert.match(modal.textContent, /Whiskers show source intervals/);
    assert.match(modal.textContent, /median age of references/);
    assert.ok(modal.querySelector('a[download="citation-latency.csv"]'));
  } finally { await cleanup(); }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React, { act } from 'react';
import { JSDOM } from 'jsdom';
import { METRIC_CHART_EVIDENCE } from '../src/data/metric-chart-visibility.ts';
import { DraftChartPanel } from '../src/components/draft-chart-panel.tsx';
import { FieldVelocityGraphDetail } from '../src/components/field-velocity-graph.tsx';
import { fieldVelocityGraph } from '../src/data/field-velocity-links.ts';
import { whenChartRegistered } from '../src/lib/chart-export-api.ts';
import { buildChartImage } from '../src/lib/chart-export.ts';
import { mount } from './modal-helpers.mjs';
import { CONNECTOME_STUDY_LABEL_DELTA, restoreBeforeRecordingLabels } from './helpers/pr144-main-integration.mjs';
import { restoreReviewedFile, sha256 } from '../scripts/qa/build-reviewed-delta.mjs';

globalThis.React = React;
const neurons = METRIC_CHART_EVIDENCE['Largest published connectome over time'].plots.find(plot => plot.id === 'largest-connectome-neurons');
const eyewire = neurons.points.find(point => point.id === 'eyewire-ii-neurons-2026');
const sheetCredit = {
  title: 'EM Datasets, shared by Forrest Collman',
  url: 'https://docs.google.com/spreadsheets/d/1PukHvhxTqC72tau9HDnq1LKIl3F6V_FGr_y3G-jjZ-k/edit#gid=0',
};
const anchor = 'metric-panel-largest-connectome-neurons';
const mountNeurons = () => mount(React.createElement(DraftChartPanel, { plot: neurons, anchor }), '#selected-published-connectomes-neuron-counts');

test('historical presentation replay removes only the direct-label code delta', () => {
  for (const { path, beforeSha256, afterSha256 } of CONNECTOME_STUDY_LABEL_DELTA.files) {
    const source = restoreBeforeRecordingLabels(readFileSync(path, 'utf8'), path);
    assert.equal(sha256(source), afterSha256, path);
    const undo = text => restoreReviewedFile(text, CONNECTOME_STUDY_LABEL_DELTA, path);
    assert.equal(sha256(undo(source)), beforeSha256, path);
    const mutate = text => text.replace(/^([^\n]*)/, '$1 // unrelated change');
    assert.equal(undo(mutate(source)), mutate(undo(source)), path);
  }
});

test('modal Sources credits the discovery spreadsheet separately from the primary point papers', async () => {
  const cleanup = await mountNeurons();
  try {
    const modal = document.querySelector('dialog[open]');
    assert.equal(modal?.querySelector('h2').textContent, neurons.title);
    const sources = modal.querySelector('.mx-sources');
    const credit = [...sources.querySelectorAll('a')].filter(link => link.href === sheetCredit.url);
    assert.equal(credit.length, 1, 'Expected one linked discovery-source credit in Sources');
    assert.equal(credit[0].textContent.trim(), `${sheetCredit.title} ↗`);
    for (const point of neurons.points) assert.ok(modal.querySelector(`.mx-data a[href="${point.sourceUrl}"]`));
    const row = [...modal.querySelectorAll('tbody tr')].find(row => row.querySelector('th').textContent.includes('Eyewire II'));
    assert.ok(row, 'Eyewire II has a source row');
    assert.equal(row.cells[2].textContent, '>25,000');
    assert.equal(row.querySelector('a').href, eyewire.sourceUrl);
    assert.equal(row.querySelector('blockquote').textContent, eyewire.quote);
    assert.ok(row.textContent.includes(eyewire.note));
  } finally { await cleanup(); }
});

test('selected data download preserves sheet credit and exact primary points', async () => {
  const cleanup = await mountNeurons();
  try {
    const download = document.querySelector('dialog[open] .mx-data a[data-selected-plot-json]');
    assert.equal(download?.download, `neuro-atlas-${neurons.id}.json`);
    const prefix = 'data:application/json;charset=utf-8,';
    assert.ok(download.href.startsWith(prefix));
    const data = JSON.parse(decodeURIComponent(download.href.slice(prefix.length)));
    assert.deepEqual(data.curationSource, sheetCredit);
    assert.deepEqual(data.points, neurons.points);
    assert.deepEqual(data.points.filter(point => point.id === eyewire.id).map(({ y, qualifier, sourceUrl }) => [y, qualifier, sourceUrl]), [[25000, '>', eyewire.sourceUrl]]);
  } finally { await cleanup(); }
});

test('the preview retains its qualifiers and has no direct labels', async () => {
  const cleanup = await mountNeurons();
  try {
    const preview = document.querySelector('[data-draft-preview]');
    assert.match(preview.querySelector('[data-qualified-observation="eyewire-ii-neurons-2026"]')?.textContent, /Eyewire II: >25,000/);
    assert.equal(preview.querySelectorAll('[data-study-label]').length, 0);
    assert.ok(preview.querySelector('[data-draft-group-legend]'));
  } finally { await cleanup(); }
});

test('dedicated chart and export directly identify every source mark without a numbered or color lookup', async () => {
  const entry = fieldVelocityGraph(anchor);
  const cleanup = await mount(React.createElement(FieldVelocityGraphDetail, { entry }), '', win => {
    win.history.replaceState({}, '', `/field-velocity/${entry.slug}`);
  });
  let output;
  try {
    const spec = (await whenChartRegistered(anchor)).getChart();
    assert.equal(spec.svg.parentElement.closest('figure').querySelectorAll('[data-draft-group-legend], [data-point-annotation]').length, 0,
      'Remove both secondary lookup lists from the expanded chart');
    const marks = svg => [...svg.querySelectorAll('[data-source-observation]')].map(mark =>
      ['data-source-observation', 'cx', 'cy', 'r'].map(attr => mark.getAttribute(attr)));
    const live = spec.svg;
    output = new JSDOM(buildChartImage(spec, window.location.href).svg, { contentType: 'image/svg+xml' });
    const doc = output.window.document;
    assert.deepEqual(marks(doc), marks(live), 'Export preserves each measurement center and radius');
    for (const surface of [live, doc]) {
      assert.deepEqual([...surface.querySelectorAll('[data-study-label]')].map(el => el.getAttribute('data-study-label')).sort(), neurons.points.map(point => point.id).sort());
      for (const [id, value] of [['microns-neurons', 'MICrONS'], ['white-1986-canonical-neurons', 'White (C. elegans)'],
        ['malecns-neurons-2025', 'MaleCNS'], ['hemibrain-neurons', 'Hemibrain ≈25,000'], ['eyewire-ii-neurons-2026', 'Eyewire II >25,000']]) {
        assert.equal(surface.querySelector(`[data-study-label="${id}"]`)?.textContent, value);
      }
      assert.match(surface.querySelector('[data-study-scope]')?.textContent ?? '', /whole brains.*partial/i);
      assert.match(surface.querySelector('[data-study-scope]')?.textContent ?? '', /Eyewire II: 2026 preprint v1/);
      assert.equal(surface.querySelectorAll('[data-annotation-key], [data-export-point-key]').length, 0);
      for (const leader of surface.querySelectorAll('[data-annotation-leader]')) {
        const id = leader.getAttribute('data-annotation-leader');
        const mark = surface.querySelector(`[data-source-observation="${id}"]`);
        for (const axis of ['x', 'y']) assert.equal(leader.getAttribute(`${axis}1`), mark.getAttribute(`c${axis}`));
        const [x1, y1, x2, y2] = ['x1', 'y1', 'x2', 'y2'].map(a => Number(leader.getAttribute(a)));
        assert.ok(x1 !== x2 || y1 !== y2);
        for (const neighbor of surface.querySelectorAll(`[data-source-observation]:not([data-source-observation="${id}"])`)) {
          const [cx, cy, r] = ['cx', 'cy', 'r'].map(a => Number(neighbor.getAttribute(a)));
          const dx = x2 - x1, dy = y2 - y1;
          const t = Math.max(0, Math.min(1, ((cx - x1) * dx + (cy - y1) * dy) / (dx * dx + dy * dy)));
          assert.ok(Math.hypot(cx - x1 - t * dx, cy - y1 - t * dy) > r, `${id} crosses ${neighbor.getAttribute('data-source-observation')}`);
        }
      }
    }
    assert.equal(doc.querySelector('[data-export-info]')?.textContent, 'More information on Neuro Atlas.');
    assert.ok(doc.querySelector('[data-export-footer]').textContent.includes('/field-velocity/selected-published-connectomes-neuron-counts'));
  } finally { output?.window.close(); await cleanup(); }
});

test('a direct study name opens the same source readout without adding a second tab stop', async () => {
  const entry = fieldVelocityGraph(anchor);
  const cleanup = await mount(React.createElement(FieldVelocityGraphDetail, { entry, pageHeading: React.createElement('h1', null, entry.title) }), '', win => {
    win.history.replaceState({}, '', `/field-velocity/${entry.slug}`);
  });
  try {
    const svg = (await whenChartRegistered(anchor)).getChart().svg;
    const microns = '[data-study-label="microns-neurons"]';
    assert.equal(svg.querySelector(microns).getAttribute('tabindex'), '-1');
    assert.equal(svg.querySelector('[data-source-observation="microns-neurons"]').getAttribute('tabindex'), '0');
    await act(async () => svg.querySelector(microns).dispatchEvent(new MouseEvent('click', { bubbles: true })));
    const readout = document.querySelector('[data-inspector-point][data-pinned]');
    assert.match(readout?.textContent ?? '', /MICrONS.*84,035/s);
  } finally { await cleanup(); }
});

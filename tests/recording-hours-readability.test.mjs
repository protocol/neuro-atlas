import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React, { act } from 'react';
import { JSDOM } from 'jsdom';
import { METRIC_CHART_EVIDENCE } from '../src/data/metric-chart-visibility.ts';
import { recordingAverages } from '../src/data/recording-hours-coverage.ts';
import { DraftChartPlot } from '../src/components/draft-chart-plot.tsx';
import { FieldVelocityGraphDetail } from '../src/components/field-velocity-graph.tsx';
import { fieldVelocityGraph } from '../src/data/field-velocity-links.ts';
import { whenChartRegistered } from '../src/lib/chart-export-api.ts';
import { buildChartImage } from '../src/lib/chart-export.ts';
import { mount } from './modal-helpers.mjs';
import { RECORDING_DATASET_LABEL_DELTA, restoreBeforeRecordingLabels } from './helpers/pr144-main-integration.mjs';
import { sha256 } from '../scripts/qa/build-reviewed-delta.mjs';

globalThis.React = React;
const plot = METRIC_CHART_EVIDENCE['Neural recording hours collected over time'].plots[0];

test('rewind only the two exact presentation files without updating the earlier connectome fixture', () => {
  for (const { path, beforeSha256, afterSha256 } of RECORDING_DATASET_LABEL_DELTA.files) {
    const source = readFileSync(path, 'utf8');
    const mutate = text => text.replace(/^([^\n]*)/, '$1 // unrelated change');
    assert.equal(sha256(source), afterSha256, path);
    assert.equal(sha256(restoreBeforeRecordingLabels(source, path)), beforeSha256, path);
    assert.equal(restoreBeforeRecordingLabels(mutate(source), path), mutate(restoreBeforeRecordingLabels(source, path)), path);
  }
});

test('recording averages use one decimal and minutes below one hour, with conservative lower bounds', () => {
  const earlier = plot.points.find(p => p.id === 'tusz-scalp-eeg-2017-08-04');
  const latest = plot.points.find(p => p.id === 'tusz-scalp-eeg-2020-05-09');
  assert.equal(recordingAverages(earlier), 'Calculated average: ≈1.7 h/patient · ≈37.2 min/session');
  assert.equal(recordingAverages(latest), 'Calculated average: ≈1.6 h/patient · ≈24.7 min/session');
  const single = { ...latest, recordingCoverage: { ...latest.recordingCoverage, count: 1, sessions: 1 } };
  assert.match(recordingAverages({ ...single, y: 0.5 }), /≈30\.0 min\/patient · ≈30\.0 min\/session/);
  assert.match(recordingAverages({ ...single, y: 1 }), /≈1\.0 h\/patient · ≈1\.0 h\/session/);
  assert.match(recordingAverages({ ...single, y: 1.04 }), /≈1\.0 h\/patient · ≈1\.0 h\/session/);
  assert.match(recordingAverages({ ...single, y: 1, qualifier: '>', recordingCoverage: { ...single.recordingCoverage, count: 7 } }), />8\.5 min\/patient/);
  assert.match(recordingAverages(plot.points.find(p => p.id.startsWith('poyo-'))), />14\.2 h\/animal.*both values are lower bounds/);
});

test('each bar identifies its metric in the UI and PNG; equal patient counts retain equal bars despite different session averages', async () => {
  const cleanup = await mount(React.createElement(DraftChartPlot, { plot, shareAnchor: 'metric-recording-hours' }));
  let out;
  try {
    const spec = (await whenChartRegistered('metric-recording-hours')).getChart();
    const selected = plot.points.filter(p => ['tusz-scalp-eeg-2019-07-22', 'tusz-scalp-eeg-2020-04-23', 'tusz-scalp-eeg-2020-05-09'].includes(p.id));
    assert.deepEqual(selected.map(p => p.recordingCoverage.count), [692, 692, 692]);
    assert.equal(new Set(selected.map(p => p.recordingCoverage.sessions)).size, 3);
    for (const p of selected) {
      const row = document.querySelector(`[data-recording-coverage-row="${p.id}"]`);
      assert.deepEqual([...row.querySelectorAll('[data-recording-bar-label]')].map(e => e.textContent), ['Recording hours', 'Patient count']);
      assert.equal(row.querySelector('[data-recording-bar="contributors"] [data-recording-bar-fill]').style.width, '100%');
      const key = spec.pointKey.find(k => k.pointId === p.id);
      assert.deepEqual(key.barLabels, ['Recording hours', 'Patient count']);
      assert.equal(key.bars[1].fraction, 1);
    }
    assert.match(document.querySelector('[data-recording-coverage-list]').textContent, /equal contributor counts.*equal bars/i);
    const image = buildChartImage(spec, window.location.href);
    out = new JSDOM(image.svg, { contentType: 'image/svg+xml' });
    for (const p of selected) {
      const key = out.window.document.querySelector(`[data-export-point-id="${p.id}"]`);
      assert.deepEqual([...key.querySelectorAll('[data-export-bar-label]')].map(e => e.textContent), ['Recording hours', 'Patient count']);
      assert.match(key.textContent, /≈1\.6 h\/patient/);
      assert.match(key.textContent, /min\/session/);
    }
    assert.deepEqual(spec.pointKey.find(k => k.pointId.startsWith('poyo-')).barLabels, ['Recording hours', 'Animal count']);
    assert.deepEqual(spec.pointKey.find(k => k.pointId.startsWith('japaneeg-')).barLabels, ['Recording hours', 'Participant count']);
  } finally { out?.window.close(); await cleanup(); }
});

test('the dedicated recording-hours chart and PNG identify seven datasets directly without replacing coverage evidence', async () => {
  const anchor = 'neural-recording-hours';
  const entry = fieldVelocityGraph(anchor);
  const cleanup = await mount(React.createElement(FieldVelocityGraphDetail, { entry, pageHeading: React.createElement('h1', null, entry.title) }), '', win => {
    win.history.replaceState({}, '', `/neuro-atlas/field-velocity/${entry.slug}`);
  });
  let out;
  try {
    const spec = (await whenChartRegistered(anchor)).getChart();
    const svg = spec.svg;
    assert.equal(svg.closest('figure').querySelectorAll('[data-draft-group-legend], [data-point-annotation]').length, 0);
    assert.equal(svg.closest('figure').querySelectorAll('[data-recording-coverage-row]').length, 14);
    assert.equal(spec.legend, undefined);
    const image = buildChartImage(spec, window.location.href);
    out = new JSDOM(image.svg, { contentType: 'image/svg+xml' });
    const expected = {
      'neuralink-reported-hours-2026-10-01': 'Neuralink >50,000 h',
      'tusz-scalp-eeg-2020-05-09': 'TUSZ releases',
      'ajile12-intracranial-2022-01-27': 'AJILE12',
      'poyo-primate-training-2023-10-24': 'POYO-1 >100 h',
      'japaneeg-scalp-eeg-2026-05-31': 'JapanEEG',
      'braingate-t15-independent-use-2026-06-15': 'BrainGate T15 ≈3,800 h',
      'cneuromod-fmri-decoder-subset-2026-12-10': 'CNeuroMod subset',
    };
    for (const surface of [svg, out.window.document]) {
      const labels = [...surface.querySelectorAll('[data-study-label]')];
      assert.deepEqual(Object.fromEntries(labels.map(label => [label.getAttribute('data-study-label'), label.textContent])), expected);
      assert.equal(surface.querySelectorAll('[data-annotation-key], [data-export-point-key-badge]').length, 0);
      assert.equal(surface.querySelectorAll('[data-source-observation]').length, 14);
      assert.match(surface.querySelector('[data-study-scope]').textContent, /TUSZ releases overlap.*company-held.*BCI use.*training data/s);
    }
    assert.equal(out.window.document.querySelectorAll('[data-export-point-id]').length, 14);
    const label = svg.querySelector('[data-study-label="tusz-scalp-eeg-2020-05-09"]');
    assert.equal(label.getAttribute('tabindex'), '-1');
    assert.equal(svg.querySelector('[data-source-observation="tusz-scalp-eeg-2020-05-09"]').getAttribute('tabindex'), '0');
    await act(async () => label.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    assert.match(document.querySelector('[data-inspector-point][data-pinned]')?.textContent ?? '', /TUSZ v1\.5\.2.*1,074 h.*692 patients.*2,608 sessions/s);
  } finally { out?.window.close(); await cleanup(); }
});

test('the compact recording-hours card keeps its existing qualifiers and has no expanded labels', async () => {
  const cleanup = await mount(React.createElement(DraftChartPlot, { plot, preview: true }));
  try {
    assert.equal(document.querySelectorAll('[data-study-label]').length, 0);
    assert.ok(document.querySelector('[data-draft-group-legend]'));
    for (const p of plot.points.filter(p => p.qualifier)) assert.ok(document.querySelector(`[data-qualified-observation="${p.id}"]`), p.id);
  } finally { await cleanup(); }
});

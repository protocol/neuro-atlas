import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { FieldVelocityGraphDetail } from '../src/components/field-velocity-graph.tsx';
import { fieldVelocityGraph } from '../src/data/field-velocity-links.ts';
import { METRIC_CHART_EVIDENCE } from '../src/data/metric-chart-visibility.ts';
import { whenChartRegistered } from '../src/lib/chart-export-api.ts';
import { mount } from './modal-helpers.mjs';

globalThis.React = React;
const id = 'meta-ubm-pretraining-2026-12-09';
const paper = 'https://raw.githubusercontent.com/facebookresearch/universal-brain/8bb91c7dfe6336eb3839436aee4568d4b9bad0ed/paper/universal_brain_model.pdf#page=43';

test('one source-dated UBM point is plotted, labeled and exported as reused training data', async () => {
  const [plot] = METRIC_CHART_EVIDENCE['Neural recording hours collected over time'].plots;
  const matches = plot.points.filter(point => point.id === id);
  assert.equal(matches.length, 1, 'Plot one Meta FAIR UBM training corpus checkpoint');
  const [point] = matches;
  assert.equal(point.y, 113100);
  assert.equal(point.qualifier, '≈');
  assert.equal(point.x, 2026 + (Date.UTC(2026, 11, 9) - Date.UTC(2026, 0, 1)) / (Date.UTC(2027, 0, 1) - Date.UTC(2026, 0, 1)));
  assert.equal(point.dateLabel, '2026-12-09 · study disclosure');
  assert.equal(point.sourceUrl, paper);
  assert.equal(point.marker, 'diamond');
  assert.deepEqual(plot.legend.find(item => item.label === point.group), { label: point.group, color: point.color, marker: 'diamond' });
  assert.match(point.group, /human training corpus/);
  assert.match(point.note, /526.*EEG, MEG, iEEG, fMRI, and fNIRS/);
  assert.match(point.note, /previously published.*can overlap/is);
  assert.match(point.recordingCoverage.detail, /38,100.*counted per study/i);
  assert.equal(point.recordingCoverage.count, null);
  assert.deepEqual(plot.connections.map(connection => connection.id), ['tusz-releases']);
  assert.ok(plot.connections.every(connection => !connection.pointIds.includes(id)));
  const entry = fieldVelocityGraph('neural-recording-hours');
  const cleanup = await mount(React.createElement(FieldVelocityGraphDetail, { entry }), '', win => {
    win.history.replaceState({}, '', `/field-velocity/${entry.slug}`);
  });
  try {
    const marks = document.querySelectorAll(`svg [data-source-observation="${id}"]`);
    assert.equal(marks.length, 1);
    assert.equal(marks[0].tagName, 'polygon');
    assert.match(marks[0].getAttribute('aria-label'), /≈113,100 h · unique participants not reported/i);
    const coverage = document.querySelector(`[data-recording-coverage-row="${id}"]`);
    assert.equal(coverage.querySelectorAll('[data-recording-bar="contributors"] [data-recording-bar-fill]').length, 0);
    assert.match(coverage.textContent, /reused training corpus/i);
    const row = [...document.querySelectorAll('tbody tr')].find(candidate => candidate.querySelector(`a[href="${paper}"]`));
    assert.match(row.textContent, /526.*can overlap/is);
    const payload = JSON.parse(decodeURIComponent(document.querySelector('[data-selected-plot-json]').getAttribute('href').split(',')[1]));
    assert.deepEqual(payload.points.find(observation => observation.id === id), point);
    const spec = (await whenChartRegistered(entry.target)).getChart();
    const key = spec.pointKey.find(item => item.pointId === id);
    assert.match(key.label, /Meta FAIR UBM.*≈113,100 h.*reused training corpus/i);
    assert.match(spec.pointKeyScaleNote, /113,100 h \(approximate\)/);
  } finally { await cleanup(); }
});

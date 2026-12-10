import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import React from 'react';
import { FieldVelocityGraphDetail } from '../src/components/field-velocity-graph.tsx';
import { fieldVelocityGraph } from '../src/data/field-velocity-links.ts';
import { METRIC_CHART_EVIDENCE } from '../src/data/metric-chart-visibility.ts';
import { recordingAverages } from '../src/data/recording-hours-coverage.ts';
import { whenChartRegistered } from '../src/lib/chart-export-api.ts';
import { mount } from './modal-helpers.mjs';

globalThis.React = React;
const id = 'cneuromod-fmri-decoder-subset-2026-12-10';
const paper = 'https://raw.githubusercontent.com/facebookresearch/brain-perception-decoder/2dd06b003e5b2c469f92052083258948dbc5d800/paper/brain_perception_decoder.pdf';
const availability = 'https://paper.cneuromod.ca/data-availability/';
const average = 'Calculated average: ≈65.6 h/participant · — h/session (count not reported)';

test('Selected datasets renders and exports one source-specific, unconnected CNeuroMod fMRI observation', async () => {
  const [plot] = METRIC_CHART_EVIDENCE['Neural recording hours collected over time'].plots;
  const matches = plot.points.filter(point => point.id === id);
  assert.equal(matches.length, 1, 'Add one CNeuroMod point to the selected datasets chart');
  const [point] = matches;
  assert.equal(point.y, 262.5);
  assert.equal(point.dateLabel, '2026-12-10 · study disclosure');
  assert.equal(point.x, 2026 + (Date.UTC(2026, 11, 10) - Date.UTC(2026, 0, 1)) / (Date.UTC(2027, 0, 1) - Date.UTC(2026, 0, 1)));
  assert.deepEqual([point.recordingCoverage.count, point.recordingCoverage.unit], [4, 'participants']);
  assert.equal(recordingAverages(point), average);
  assert.equal(point.sourceUrl, `${paper}#page=12`);
  assert.deepEqual(point.supportingReferences.map(source => source.url), [`${paper}#page=2`, availability]);
  for (const phrase of [/Friends seasons 1–6.*three feature films/, /previously collected/, /openly consented/, /full.*cohort/, /season 7.*withheld/, /262\.5 h.*65\.6 h\/participant/, /study disclosure/]) assert.match(point.note, phrase);
  assert.match(point.group, /CNeuroMod.*human fMRI/);
  assert.deepEqual(plot.connections.map(connection => connection.id), ['tusz-releases']);
  assert.ok(plot.connections.every(connection => !connection.pointIds.includes(id)));
  assert.ok(plot.points.every(observation => observation.y !== 113100 && observation.y !== 93), 'No training-corpus or unrelated-hour point');
  assert.equal(plot.referenceTrendline, undefined);
  assert.equal(plot.referenceTrendlines, undefined);

  const entry = fieldVelocityGraph('neural-recording-hours');
  assert.equal(entry.slug, 'neural-recording-hours-selected-datasets');
  const cleanup = await mount(React.createElement(FieldVelocityGraphDetail, { entry }), '', win => {
    win.history.replaceState({}, '', `/field-velocity/${entry.slug}`);
  });
  try {
    const marks = document.querySelectorAll(`svg [data-source-observation="${id}"]`);
    assert.equal(marks.length, 1);
    assert.match(marks[0].getAttribute('aria-label'), /262\.5 h · 4 participants/);
    const coverage = document.querySelector(`[data-recording-coverage-row="${id}"]`);
    assert.ok(coverage.textContent.includes(average));
    const row = [...document.querySelectorAll('tbody tr')].find(candidate => candidate.querySelector(`a[href="${paper}#page=12"]`));
    assert.ok(row.textContent.includes(point.note));
    assert.ok(row.querySelector(`a[href="${availability}"]`));
    const download = document.querySelector('[data-selected-plot-json]');
    const selected = JSON.parse(decodeURIComponent(download.getAttribute('href').split(',')[1]));
    assert.deepEqual(selected.points.find(observation => observation.id === id), point);
    const key = (await whenChartRegistered(entry.target)).getChart().pointKey.find(item => item.pointId === id);
    assert.match(key.label, /262\.5 h · 4 participants/);
    assert.deepEqual(key.details, [point.dateLabel, average]);
  } finally { await cleanup(); }
});

test('CNeuroMod study and access links are distinct in the source catalog', () => {
  const catalog = JSON.parse(readFileSync('src/data/methodology-sources.json', 'utf8'));
  for (const url of [`${paper}#page=2`, `${paper}#page=12`]) assert.equal(catalog.studies.filter(([href]) => href === url).length, 1);
  assert.equal(catalog.datasets.filter(([href]) => href === availability).length, 1);
});

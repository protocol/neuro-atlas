import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { JSDOM } from 'jsdom';
import { readFileSync } from 'node:fs';
import { PaceReadings } from '../src/components/pace-readings.tsx';
import { FieldVelocityGraphDetail } from '../src/components/field-velocity-graph.tsx';
import { chartGeometry, CurveCard, PerformanceCurves } from '../src/components/performance-curves.tsx';
import { fieldVelocityGraph } from '../src/data/field-velocity-links.ts';
import { selectPace, selectPerformance } from '../src/lib/field-velocity/performance.ts';
import { translationPlot } from '../src/lib/field-velocity/translation-evidence.ts';
import { whenChartRegistered } from '../src/lib/chart-export-api.ts';
import { buildChartImage } from '../src/lib/chart-export.ts';
import { mount } from './modal-helpers.mjs';

globalThis.React = React;
const feed = JSON.parse(readFileSync('src/data/field-velocity/neurotech.snapshot.json', 'utf8'));
const axisLabels = svg => [...svg.querySelectorAll('text')]
  .filter(node => node.getAttribute('y') === '280')
  .sort((a, b) => Number(a.getAttribute('x')) - Number(b.getAttribute('x')))
  .map(node => node.textContent);

for (const surface of ['expanded', 'dedicated']) test(`actual latency producer labels readable intermediate calendar years in ${surface} and PNG serialization`, async () => {
  const entry = fieldVelocityGraph('latency-compression');
  const node = surface === 'expanded'
    ? React.createElement(PaceReadings, { data: selectPace(feed), flat: true })
    : React.createElement(FieldVelocityGraphDetail, { entry });
  const cleanup = await mount(node, surface === 'expanded' ? '#latency_compression' : '', win => {
    if (surface === 'dedicated') win.history.replaceState({ retained: true }, '', '/neuro-atlas/field-velocity/latency-compression?utm_source=neuro_atlas&utm_medium=share&utm_campaign=chart_share&utm_content=latency-compression');
  });
  let output;
  try {
    const svg = document.querySelector(surface === 'expanded' ? 'dialog[open] .pc-plot svg' : '.pc-plot svg');
    assert.ok(svg, 'Read the actual source-qualified latency chart, not a synthetic CurveCard');
    const expected = ['1992', '1995', '2000', '2005', '2010', '2015', '2022'];
    assert.deepEqual(axisLabels(svg), expected, 'Thirty years need readable interior labels, not only 1992 and 2022');
    const data = translationPlot(), geometry = chartGeometry(data);
    assert.deepEqual([...svg.querySelectorAll('[data-year-label]')].map(label => [Number(label.textContent), Number(label.getAttribute('x'))]),
      [1995, 2000, 2005, 2010, 2015].map(year => [year, geometry.x(`${year}-01-01`)]));
    assert.deepEqual([...svg.querySelectorAll('[data-curve-point]')].map(point => [Number(point.getAttribute('data-value')), Number(point.getAttribute('cx')), Number(point.getAttribute('cy'))]),
      data.points.map(point => [point.value, geometry.x(point.date), geometry.y(point.value)]));
    assert.deepEqual([...svg.querySelectorAll('[data-confidence]')].map(interval => [Number(interval.getAttribute('x1')), Number(interval.getAttribute('y1')), Number(interval.getAttribute('y2'))]),
      data.points.map(point => [geometry.x(point.date), geometry.y(point.lo), geometry.y(point.hi)]));
    const href = window.location.href, state = window.history.state;
    const registration = await whenChartRegistered(entry.slug);
    assert.ok(registration);
    const spec = registration.getChart();
    assert.ok(spec.svg === svg, 'PNG uses the same full plot');
    output = new JSDOM(buildChartImage(spec, href).svg, { contentType: 'image/svg+xml' });
    const exported = output.window.document.querySelector('svg svg');
    assert.deepEqual(axisLabels(exported), expected, 'Native PNG serializer retains each calendar label');
    assert.ok(output.window.document.querySelector('[data-export-brand="pl-rd"]'));
    assert.ok(output.window.document.querySelector('[data-export-footer]').textContent.includes('/field-velocity/latency-compression'));
    assert.equal(window.location.href, href);
    assert.deepEqual(window.history.state, state);
    if (surface === 'expanded') {
      const preview = document.querySelector('[data-performance-card="latency_compression"] .pc-preview svg');
      assert.deepEqual([...preview.querySelectorAll('text')].filter(label => /^(1992|2022)$/.test(label.textContent)).map(label => label.textContent), ['1992', '2022']);
      assert.equal(preview.querySelectorAll('[data-year-label]').length, 0, 'Compact cards retain their existing density');
    }
  } finally { output?.window.close(); await cleanup(); }
});

for (const [id, expected] of [
  ['tissue-mapped', ['2011', '2015', '2020', '2025']],
  ['neural-recording-hours', ['2017', '2020', '2022', '2024', '2026']],
]) test(`retained ${id} source producer gains bounded calendar labels without moving or reconnecting observations`, async () => {
  const data = selectPerformance(feed);
  const source = data.measurements.find(series => series.id === id);
  const points = source.tracks.flatMap(track => track.points);
  const geometry = chartGeometry({ ...source, points });
  const before = JSON.stringify(source);
  const provenance = JSON.parse(readFileSync('src/data/field-velocity/neurotech.snapshot.json.provenance.json', 'utf8'));
  const cleanup = await mount(React.createElement(PerformanceCurves, { data, provenance, selection: [id], flat: true }), `#${id}`);
  let output;
  try {
    const svg = document.querySelector('dialog[open] .pc-plot svg');
    assert.deepEqual(axisLabels(svg), expected);
    assert.deepEqual([...svg.querySelectorAll('[data-curve-point]')].map(point => [Number(point.getAttribute('data-value')), Number(point.getAttribute('cx')), Number(point.getAttribute('cy'))]),
      points.map(point => [point.value, geometry.x(point.date), geometry.y(point.value)]));
    assert.equal(svg.querySelectorAll('[data-curve-series], [data-frontier-line]').length, 0, 'Sparse measurements remain separate observations');
    const registration = await whenChartRegistered(id);
    output = new JSDOM(buildChartImage(registration.getChart(), window.location.href).svg, { contentType: 'image/svg+xml' });
    assert.deepEqual(axisLabels(output.window.document.querySelector('svg svg')), expected);
    assert.equal(JSON.stringify(source), before);
    assert.equal(document.querySelector('.pc-preview [data-year-label]'), null);
  } finally { output?.window.close(); await cleanup(); }
});

for (const [name, dates, expected] of [
  ['four-year source window', ['2018-01-01', '2022-01-01'], ['2018', '2019', '2020', '2021', '2022']],
  ['ten-year source window', ['2016-01-01', '2026-01-01'], ['2016', '2018', '2020', '2022', '2024', '2026']],
  ['fifty-year source window', ['1950-01-01', '2000-01-01'], ['1950', '1960', '1970', '1980', '1990', '2000']],
  ['120-year source window', ['1900-01-01', '2020-01-01'], ['1900', '1920', '1940', '1960', '1980', '2000', '2020']],
  ['century-plus source window', ['1880-01-01', '2022-01-01'], ['1880', '1900', '1950', '2000', '2022']],
  ['partial-year endpoint clearance', ['2024-12-31', '2026-01-01'], ['2024', '2026']],
  ['single-year source window', ['2024-02-01', '2024-11-01'], ['2024', '2024']],
]) test(`automatic calendar labels choose readable intervals for a ${name}`, async () => {
  const plot = { title: 'Calendar spacing fixture', unit: 'Units', scale: 'linear', line: false,
    tracks: [{ id: 'fixture', label: 'Fixture' }],
    points: dates.map((date, index) => ({ date, value: index + 1, label: date, track: 'fixture', trackIndex: 0 })) };
  const cleanup = await mount(React.createElement(CurveCard, { detail: true, id: 'tissue-mapped', title: plot.title, eyebrow: 'Fixture', coverage: 'Synthetic spacing only', plot }));
  try {
    const svg = document.querySelector('.pc-plot svg');
    assert.deepEqual(axisLabels(svg), expected, 'Choose a small set of round calendar intervals, not a fixed five-year grid');
    const geometry = chartGeometry(plot);
    const labels = [...svg.querySelectorAll('text')].filter(node => node.getAttribute('y') === '280')
      .sort((a, b) => Number(a.getAttribute('x')) - Number(b.getAttribute('x')));
    // A conservative four-digit width at the 560px internal plot minimum:
    // 40 canonical units per endpoint, 20 per centered label, plus 8 units gap.
    const extent = label => {
      const x = Number(label.getAttribute('x')), anchor = label.getAttribute('text-anchor');
      return anchor === 'middle' ? [x - 20, x + 20] : anchor === 'end' ? [x - 40, x] : [x, x + 40];
    };
    for (let index = 1; index < labels.length; index++) assert.ok(extent(labels[index])[0] - extent(labels[index - 1])[1] >= 8, 'Neighboring calendar labels retain a readable gap');
    for (const label of svg.querySelectorAll('[data-year-label]')) {
      const time = Date.parse(`${label.textContent}-01-01`);
      assert.ok(time > geometry.minTime && time < geometry.maxTime, 'Interior January ticks stay inside the exact source domain');
      assert.equal(Number(label.getAttribute('x')), geometry.x(`${label.textContent}-01-01`));
    }
    assert.deepEqual([...svg.querySelectorAll('[data-curve-point]')].map(point => Number(point.getAttribute('cx'))), plot.points.map(point => geometry.x(point.date)));
  } finally { await cleanup(); }
});

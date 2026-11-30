import test from 'node:test';
import assert from 'node:assert/strict';
import React, { act } from 'react';
import { GoogleTrends } from '../src/components/google-trends.tsx';
import { CurveCard, PerformanceCurves } from '../src/components/performance-curves.tsx';
import { PublicationCharts } from '../src/components/publication-charts.tsx';
import { parsePublicationSnapshot, selectPublicationCharts } from '../src/lib/publication-data.ts';
import { ParticipantCommitments } from '../src/components/participant-commitments.tsx';
import { selectPerformance } from '../src/lib/field-velocity/performance.ts';
import { buildChartImage } from '../src/lib/chart-export.ts';
import { whenChartRegistered } from '../src/lib/chart-export-api.ts';
import { readFileSync } from 'node:fs';
import { ChartExplorationContext } from '../src/components/chart-exploration-context.ts';
import { DraftChartPlot } from '../src/components/draft-chart-plot.tsx';
import { humanRetinalScenario } from '../src/data/sensory-context.ts';
import { METRIC_CHART_EVIDENCE } from '../src/data/metric-chart-visibility.ts';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import * as presentation from '../src/lib/chart-presentation.ts';
import { mount } from './modal-helpers.mjs';

globalThis.React = React;
const palette = ['var(--accent)', '#238e91', '#cd732f', '#9275ca', '#cb6285', '#647d3d', '#447dc4'];
function fixedStroke(mark, width) {
  assert.ok(mark, 'Expected plotted mark');
  assert.equal(Number(mark.getAttribute('stroke-width')), width);
  assert.equal(mark.getAttribute('vector-effect'), 'non-scaling-stroke', 'Width stays in screen pixels at every SVG scale');
  assert.equal(Number(mark.getAttribute('data-export-stroke-width')), width, 'Export uses the same intentional stroke role');
}

test('Trends uses shared fixed 2px series and 1px grids with the default categorical palette', async () => {
  const previous = globalThis.ResizeObserver, observers = [];
  globalThis.ResizeObserver = class {
    constructor(callback) { this.callback = callback; observers.push(this); }
    observe(target) { this.target = target; }
    disconnect() { this.disconnected = true; }
  };
  let scale = 1, cleanup;
  try {
    cleanup = await mount(React.createElement(GoogleTrends, { flat: true, selection: ['neurotech'] }), '#google-trends-neurotech', window => {
      window.SVGElement.prototype.getScreenCTM = () => ({ a: scale, b: 0 });
    });
    let geometry;
    for (const next of [.6, 1, 1.6]) {
      scale = next;
      await act(async () => { for (const observer of observers.filter(o => !o.disconnected)) observer.callback([{ contentRect: { width: 600 } }]); });
      for (const svg of document.querySelectorAll('.gt-preview svg, dialog .gt-plot svg')) {
        const lines = [...svg.querySelectorAll('[data-trend-line]')];
        assert.equal(lines.length, 2);
        lines.forEach((line, index) => { fixedStroke(line, 2); assert.equal(line.getAttribute('stroke'), palette[index]); });
        assert.equal(lines[1].getAttribute('stroke-dasharray'), '7 3', 'Comparison dash semantics survive');
        for (const grid of svg.querySelectorAll('line:not([data-year-guide])')) { fixedStroke(grid, 1); assert.equal(grid.getAttribute('stroke'), 'var(--border)'); }
      }
      const current = [...document.querySelectorAll('dialog [data-trend-line]')].map(line => [line.dataset.trendLine, line.getAttribute('d')]);
      if (geometry) assert.deepEqual(current, geometry, 'Style normalization never moves data');
      geometry = current;
    }
    assert.deepEqual(presentation.CHART_CATEGORICAL_PALETTE, palette);
    assert.equal(document.querySelector('dialog .gt-legend li:nth-child(2) span').style.borderColor, 'rgb(35, 142, 145)');
  } finally {
    if (cleanup) await cleanup();
    if (previous === undefined) delete globalThis.ResizeObserver; else globalThis.ResizeObserver = previous;
  }
});


test('draft categories share paint and screen-space roles without replacing source, species or reference colors', () => {
  const points = palette.flatMap((_, i) => [0, 1].map(j => ({ id: `p${i}-${j}`, x: 2020 + j, y: i + 2 + j, label: `Point ${i}-${j}`, group: `Group ${i}`, sourceTitle: 'Fixture', quote: 'Fixture', dateLabel: `${2020+j}` })));
  const plot = { id: 'fixture', title: 'Fixture', xLabel: 'Year', yLabel: 'Units', scale: 'linear', scope: 'Fixture', points,
    connections: palette.map((_, i) => ({ id: `g${i}`, label: `Group ${i}`, pointIds: [`p${i}-0`, `p${i}-1`] })),
    referenceTrendline: { id: 'fit', label: 'Source fit', note: 'Fixture', color: '#abc123', points: [{ x: 2020, y: 2 }, { x: 2021, y: 3 }] } };
  const before = JSON.stringify(plot);
  for (const preview of [true, false]) {
    const dom = new JSDOM(renderToStaticMarkup(React.createElement(DraftChartPlot, { plot, preview })));
    try {
      const doc = dom.window.document;
      for (const [i, color] of palette.entries()) {
        const mark = doc.querySelector(`[data-source-observation="p${i}-0"]`);
        assert.equal(mark.getAttribute('fill') === 'none' ? mark.getAttribute('stroke') : mark.getAttribute('fill'), color);
        const line = doc.querySelector(`[data-observation-series="g${i}"]`);
        fixedStroke(line, 2);
        assert.equal(line.getAttribute('stroke'), color);
        assert.equal(line.getAttribute('points'), [0, 1].map(j => { const mark = doc.querySelector(`[data-source-observation="p${i}-${j}"]`); return `${mark.getAttribute('cx')},${mark.getAttribute('cy')}`; }).join(' '));
      }
      fixedStroke(doc.querySelector('[data-reference-trendline]'), 2);
      assert.equal(doc.querySelector('[data-reference-trendline]').getAttribute('stroke'), '#abc123');
      for (const grid of doc.querySelectorAll('.draft-plot-gridline, [data-year-guide]')) fixedStroke(grid, 1);
    } finally { dom.window.close(); }
  }
  assert.equal(JSON.stringify(plot), before);
  for (const semanticPlot of Object.values(METRIC_CHART_EVIDENCE).flatMap(e => e.plots)) {
    const before = JSON.stringify(semanticPlot);
    const dom = new JSDOM(renderToStaticMarkup(React.createElement(DraftChartPlot, { plot: semanticPlot, preview: true })));
    try {
      for (const point of semanticPlot.points.filter(p => p.color)) {
        const mark = dom.window.document.querySelector(`[data-source-observation="${point.id}"]`);
        assert.ok([mark.getAttribute('fill'), mark.getAttribute('stroke')].includes(point.color), `${semanticPlot.id}/${point.id}: retain explicit scientific paint`);
      }
      for (const fit of semanticPlot.referenceTrendlines ?? (semanticPlot.referenceTrendline ? [semanticPlot.referenceTrendline] : [])) {
        const line = dom.window.document.querySelector(`[data-reference-trendline="${fit.id ?? semanticPlot.id}"]`);
        assert.equal(line.getAttribute('stroke'), fit.color); fixedStroke(line, 2);
      }
      assert.equal(JSON.stringify(semanticPlot), before);
    } finally { dom.window.close(); }
  }
});


test('curve tracks use the shared palette and fixed strokes in preview, detail and export metadata', async () => {
  const plot = { title: 'Fixture', unit: 'Units', scale: 'linear', line: false, connectTracks: palette.map((_, i) => `t${i}`),
    tracks: palette.map((_, i) => ({ id: `t${i}`, label: `Track ${i}` })),
    points: palette.flatMap((_, i) => [0, 1].map(j => ({ date: `${2020+j}-01-01`, value: 2 + i + j, track: `t${i}`, trackIndex: i, label: `Point ${i}-${j}` }))) };
  const before = JSON.stringify(plot);
  const cleanup = await mount(React.createElement(CurveCard, { id: 'tissue-mapped', title: plot.title, eyebrow: 'Fixture', coverage: 'Scope', plot }), '#tissue-mapped');
  try {
    for (const svg of document.querySelectorAll('.pc-preview svg, dialog .pc-plot svg')) {
      for (const [i, color] of palette.entries()) {
        const line = svg.querySelector(`[data-curve-series="t${i}"]`);
        fixedStroke(line, 2); assert.equal(line.getAttribute('stroke'), color);
      }
      for (const grid of svg.querySelectorAll('.pc-gridline, [data-year-guide]')) fixedStroke(grid, 1);
    }
    const spec = (await whenChartRegistered('tissue-mapped')).getChart();
    assert.deepEqual(spec.legend.map(row => row.color), palette);
    assert.equal(JSON.stringify(plot), before);
  } finally { await cleanup(); }
});

test('repeated fly scopes retain neuron-count colors across synapses and Neuralink has one program color', async () => {
  const allPlots = Object.values(METRIC_CHART_EVIDENCE).flatMap(e => e.plots);
  const expected = { 'Whole adult fly': '#238e91', 'Partial adult fly': '#cd732f', 'Whole larval fly': '#9275ca' };
  for (const id of ['largest-connectome-neurons', 'largest-connectome-synapses', 'neuralink-cumulative']) {
    const plot = allPlots.find(p => p.id === id), before = JSON.stringify(plot);
    const cleanup = await mount(React.createElement(DraftChartPlot, { plot }));
    try {
      for (const point of plot.points.filter(point => expected[point.group] || point.group === 'Neuralink')) {
        const mark = document.querySelector(`svg [data-source-observation="${point.id}"]`), color = point.color ?? expected[point.group] ?? '#238e91';
        assert.ok([mark.getAttribute('fill'), mark.getAttribute('stroke')].includes(color), `${id}/${point.group}: exact identity paint`);
      }
      assert.equal(JSON.stringify(plot), before);
    } finally { await cleanup(); }
  }
  const cleanup = await mount(React.createElement(ParticipantCommitments), '#revealed_commitments');
  try {
    const line = document.querySelector('dialog [data-curve-series="neuralink-cumulative"]');
    fixedStroke(line, 2); assert.equal(line.getAttribute('stroke'), '#238e91');
    const spec = (await whenChartRegistered('revealed_commitments')).getChart();
    assert.equal(spec.legend.find(row => row.label.startsWith('Neuralink')).color, '#238e91');
  } finally { await cleanup(); }
});

test('historical recording point key matches its plotted theme primary rather than a stray blue literal', async () => {
  const feed = JSON.parse(readFileSync('src/data/field-velocity/neurotech.snapshot.json', 'utf8'));
  const provenance = JSON.parse(readFileSync('src/data/field-velocity/neurotech.snapshot.json.provenance.json', 'utf8'));
  const cleanup = await mount(React.createElement(PerformanceCurves, { data: selectPerformance(feed), provenance, flat: true, selection: ['simultaneously-recorded-neurons'] }), '#simultaneously-recorded-neurons');
  try {
    const spec = (await whenChartRegistered('simultaneously-recorded-neurons')).getChart();
    const primary = document.querySelector('dialog [data-curve-point]').getAttribute('fill');
    assert.equal(primary, palette[0]);
    assert.ok(spec.pointKey.length > 0);
    for (const key of spec.pointKey) assert.equal(key.color, primary);
    const fit = document.querySelector('dialog [data-historical-fit] polyline');
    fixedStroke(fit, 2); assert.equal(fit.getAttribute('stroke'), palette[1]);
    assert.equal(spec.legend.find(row => row.marker === 'line').color, palette[1]);
  } finally { await cleanup(); }
});


test('publication lines share categorical paint and screen-space roles while sector and growth-status palettes stay semantic', async () => {
  const snapshot = JSON.parse(readFileSync('src/data/publications/publication-charts.snapshot.json', 'utf8'));
  const before = JSON.stringify(snapshot), selected = selectPublicationCharts(parsePublicationSnapshot(snapshot));
  for (const anchor of ['publication-output', 'publication-growth']) {
    const cleanup = await mount(React.createElement(PublicationCharts, { snapshot }), `#${anchor}`);
    try {
      const annual = document.querySelector('[data-publication-card="publication-output"] .publication-preview svg');
      const annualLines = [...annual.querySelectorAll('polyline')];
      assert.equal(annualLines.length, 2);
      for (const line of annualLines) fixedStroke(line, 2);
      assert.deepEqual(annualLines.map(line => line.getAttribute('stroke')), [palette[1], palette[0]]);
      for (const grid of annual.querySelectorAll('line')) fixedStroke(grid, 1);
      if (anchor === 'publication-output') {
        const full = document.querySelector('dialog svg');
        for (const line of full.querySelectorAll('polyline')) fixedStroke(line, 2);
        const spec = (await whenChartRegistered(anchor)).getChart();
        assert.deepEqual(spec.legend.map(row => row.color), [palette[0], palette[1], '#a6b0bf']);
      } else {
        const svg = document.querySelector('dialog [data-growth-export]');
        for (const stem of svg.querySelectorAll('[data-growth-stem]')) fixedStroke(stem, 2);
        for (const line of svg.querySelectorAll('[data-neurotech-average]')) { fixedStroke(line, 1); assert.equal(line.getAttribute('stroke-dasharray'), '5 5'); }
        for (const grid of svg.querySelectorAll('line[stroke="var(--border)"]:not([data-growth-section-separator])')) fixedStroke(grid, 1);
        for (const separator of svg.querySelectorAll('[data-growth-section-separator]')) fixedStroke(separator, .75);
        for (const row of svg.querySelectorAll('[data-growth-row]')) {
          const color = { above: '#115ef7', within: '#98a2b3', below: '#e8a132', unavailable: '#98a2b3' }[row.dataset.baselineStatus];
          const mark = row.querySelector('[data-growth-series]');
          if (mark) assert.ok([mark.getAttribute('fill'), mark.getAttribute('stroke')].includes(color));
          assert.equal(row.querySelector('[data-growth-label]')?.getAttribute('stroke-width') ?? '4', '4', 'Status label halos are not data-line strokes');
        }
        const matched = document.querySelector('dialog [data-baseline-option="matched"]');
        assert.ok(matched, 'Matched-baseline control exists');
        await act(async () => matched.click());
        const ticks = [...document.querySelectorAll('dialog [data-growth-reference-tick], dialog [data-growth-reference-key] line')];
        assert.ok(ticks.length > 0);
        for (const tick of ticks) { fixedStroke(tick, 2); assert.equal(tick.getAttribute('stroke'), '#a6b0bf'); }
      }
      for (const cell of document.querySelectorAll('[data-sector]')) {
        const sector = selected.sectors.find(row => row.sector === cell.dataset.sector);
        if (sector && cell.localName === 'rect') assert.equal(cell.getAttribute('fill'), sector.color);
      }
      assert.equal(JSON.stringify(snapshot), before);
    } finally { await cleanup(); }
  }
});


test('optional draft fit and sensory reference use fixed roles without changing their dash, paint or source inputs', async () => {
  const plot = Object.values(METRIC_CHART_EVIDENCE).flatMap(e => e.plots).find(plot => plot.id === 'bci-bitrate');
  const before = JSON.stringify(plot);
  const cleanup = await mount(React.createElement(ChartExplorationContext.Provider, { value: { settings: { extrapolate: true, sensory: true }, update() {} } }, React.createElement(DraftChartPlot, { plot })));
  try {
    const fitted = document.querySelector('[data-exploration-fit-window]'), continuation = document.querySelector('[data-exploration-fit-line]');
    fixedStroke(fitted, 2); fixedStroke(continuation, 2);
    assert.equal(continuation.getAttribute('stroke-dasharray'), '6 4');
    assert.equal(fitted.getAttribute('stroke'), '#7e8152', 'Authored BCI fit palette survives');
    assert.equal(continuation.dataset.fitN, '9');
    const reference = document.querySelector('[data-sensory-reference]');
    fixedStroke(reference, 1);
    assert.equal(reference.getAttribute('stroke-dasharray'), '2 5');
    assert.equal(Number(reference.dataset.value), humanRetinalScenario);
    assert.equal(JSON.stringify(plot), before);
  } finally { await cleanup(); }
});


test('curve uncertainty and optional scenario keep distinct opacity and dash roles at fixed screen widths', async () => {
  const plot = { title: 'Fixture', unit: 'Hours', scale: 'log', line: false, connectTracks: ['tusz-scalp-eeg'], tracks: [{ id: 'tusz-scalp-eeg', label: 'Synthetic TUSZ-like fixture' }],
    points: [2017, 2018, 2019, 2020].map((year, i) => ({ date: `${year}-01-01`, value: (i+1)*100, lo: (i+1)*90, hi: (i+1)*110, track: 'tusz-scalp-eeg', trackIndex: 0, label: `Synthetic point ${i}` })) };
  const before = JSON.stringify(plot);
  const cleanup = await mount(React.createElement(ChartExplorationContext.Provider, { value: { settings: { extrapolate: true }, update() {} } },
    React.createElement(CurveCard, { id: 'neural-recording-hours', title: plot.title, eyebrow: 'Fixture', coverage: 'Scope', plot })), '#neural-recording-hours', win => {
      win.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
    });
  try {
    const intervals = [...document.querySelectorAll('line[opacity="0.4"]')];
    assert.equal(intervals.length, 8, 'Every preview/detail source interval survives');
    for (const interval of intervals) { fixedStroke(interval, 2); assert.equal(interval.getAttribute('opacity'), '0.4'); }
    const line = document.querySelector('dialog [data-extrapolation-line]');
    fixedStroke(line, 2); assert.equal(line.getAttribute('stroke-dasharray'), '8 5');
    const refs = [...document.querySelectorAll('dialog [data-target-line]')];
    assert.ok(refs.length > 0);
    for (const reference of refs) { fixedStroke(reference, 1); assert.equal(reference.getAttribute('stroke-dasharray'), '4 4'); }
    assert.equal(JSON.stringify(plot), before);
  } finally { await cleanup(); }
});


test('export and HTML legend line keys match plotted 2px roles rather than separate heavier swatches', () => {
  const dom = new JSDOM('<svg viewBox="0 0 600 300"><polyline points="100,200 500,70" fill="none" stroke="var(--accent)" stroke-width="2" vector-effect="non-scaling-stroke" data-export-stroke-width="2"/></svg>');
  try {
    const source = dom.window.document.querySelector('svg'), before = source.outerHTML;
    const xml = buildChartImage({ svg: source, title: 'Fixture', anchor: 'tissue-mapped', notes: [], legend: [{ label: 'Observed', color: 'var(--accent)', marker: 'line' }, { label: 'Comparison', color: '#238e91', marker: 'dashed' }] }, 'https://example.org/field-velocity');
    const output = new JSDOM(xml.svg, { contentType: 'image/svg+xml' });
    try {
      const keys = [...output.window.document.querySelectorAll('svg > line')].filter(line => line.getAttribute('x2') === '70');
      assert.equal(keys.length, 2);
      for (const key of keys) assert.equal(key.getAttribute('stroke-width'), '2');
      assert.equal(keys[1].getAttribute('stroke-dasharray'), '7 3');
      assert.equal(source.outerHTML, before);
    } finally { output.window.close(); }
    const css = readFileSync('src/components/google-trends.css', 'utf8');
    assert.match(css, /\.gt-legend li span\s*\{[^}]*border-top-width:\s*2px;/);
  } finally { dom.window.close(); }
});


test('real Trends export retains fixed stroke roles and source geometry at two viewport widths in both themes', async () => {
  const cleanup = await mount(React.createElement(GoogleTrends, { flat: true, selection: ['neurotech'] }), '#google-trends-neurotech');
  try {
    const spec = (await whenChartRegistered('google-trends-neurotech')).getChart();
    const source = spec.svg;
    const geometry = [...source.querySelectorAll('[data-trend-line]')].map(line => line.getAttribute('d'));
    for (const accent of ['#115ef7', '#78a6ff']) {
      document.documentElement.style.setProperty('--accent', accent);
      let canonical;
      for (const width of [360, 1200]) {
        source.style.width = `${width}px`;
        const before = source.outerHTML;
        const image = buildChartImage(spec, window.location.href);
        const out = new JSDOM(image.svg, { contentType: 'image/svg+xml' });
        try {
          const lines = [...out.window.document.querySelectorAll('svg svg path[fill="none"]')];
          assert.deepEqual(lines.map(line => line.getAttribute('d')), geometry);
          assert.deepEqual(lines.map(line => line.getAttribute('stroke')), [accent, palette[1]]);
          for (const line of lines) { assert.equal(line.getAttribute('stroke-width'), '2'); assert.equal(line.getAttribute('vector-effect'), 'non-scaling-stroke'); }
          assert.equal(lines[1].getAttribute('stroke-dasharray'), '7 3');
          assert.equal(source.outerHTML, before, 'Serialization must not mutate the live source SVG');
          if (canonical) assert.equal(image.svg, canonical, 'Export is independent of viewport width');
          canonical = image.svg;
        } finally { out.window.close(); }
      }
    }
  } finally { await cleanup(); }
});

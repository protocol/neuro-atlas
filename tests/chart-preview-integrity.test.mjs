import test from 'node:test';
import assert from 'node:assert/strict';
import React, { act } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import { readFileSync } from 'node:fs';
import { DraftChartPlot } from '../src/components/draft-chart-plot.tsx';
import { METRIC_CHART_EVIDENCE } from '../src/data/metric-chart-visibility.ts';
import { mount } from './modal-helpers.mjs';
globalThis.React = React;
const plots = Object.values(METRIC_CHART_EVIDENCE).flatMap(e => e.plots ?? []);

test('compact previews omit mixed qualification prose; full charts retain concise keys and complete qualified source values', () => {
  for (const plot of plots.filter(p => p.points.some(point => point.qualifier))) {
    for (const preview of [true, false]) {
      const dom = new JSDOM(renderToStaticMarkup(React.createElement(DraftChartPlot, { plot, preview })));
      const doc = dom.window.document;
      const note = doc.querySelector('[data-visible-qualifications]');
      if (preview && !plot.points.every(p => p.qualifier === '≈')) {
        assert.equal(note, null, 'No detached numeric list or additional row that can displace the compact plot');
        dom.window.close();
        continue;
      }
      assert.ok(note, `${plot.id}: qualification key must not depend on inspection or opening sources`);
      assert.equal(note.closest('details, .draft-plot-inspector, [hidden]'), null);
      if (plot.points.every(p => p.qualifier === '≈')) {
        assert.match(note.textContent, /All plotted values are approximate \(≈\)/);
      } else {
        const symbols = ['≈', '≥', '>'].filter(symbol => plot.points.some(point => point.qualifier === symbol));
        assert.deepEqual([...note.querySelectorAll('[data-qualification-symbol]')].map(entry => entry.dataset.qualificationSymbol), symbols);
        assert.ok(!note.querySelector('[data-qualified-observation]'), 'Detailed values belong in the data table, not an orphan paragraph');
      }
      if (!preview) {
        const expectedHeading = plot.points.some(point => point.recordingCoverage) ? 'Recording hours / coverage' : plot.yLabel;
        assert.ok([...doc.querySelectorAll('thead th')].some(cell => cell.textContent === expectedHeading), `${plot.id}: source value units stay in their column heading`);
        for (const point of plot.points.filter(p => p.qualifier)) {
          const row = [...doc.querySelectorAll('tbody tr')].find(row => row.querySelector('th').textContent.startsWith(point.label));
          assert.ok(row, point.id);
          const value = row.querySelectorAll('td')[1].textContent;
          assert.ok(value.startsWith(point.qualifier), point.id);
          const displayValue = plot.valueSignificantDigits ? Number(point.y.toPrecision(plot.valueSignificantDigits)) : point.y;
          // Acquisition uses its existing human-readable voxels/$ formatter.
          if (plot.id !== 'acquisition-economics') assert.ok(value.includes(displayValue.toLocaleString('en-US', { maximumFractionDigits: 12 })), point.id);
        }
      }
      dom.window.close();
    }
  }
});

test('preview SVG keeps native text scale and adopts narrow card width without a fixed-height squeeze', async () => {
  let resize;
  globalThis.ResizeObserver = class { constructor(callback) { resize = callback; } observe() {} disconnect() {} };
  const cleanup = await mount(React.createElement('div', { className: 'draft-popout-preview' }, React.createElement(DraftChartPlot, { plot: plots[0], preview: true })));
  try {
    const style = document.createElement('style');
    style.textContent = readFileSync('src/components/draft-chart-plot.css', 'utf8') + readFileSync('src/components/draft-chart-panel.css', 'utf8');
    document.head.append(style);
    const svg = document.querySelector('.draft-plot-svg');
    assert.equal(getComputedStyle(svg).height, 'auto');
    await act(async () => resize([{ contentRect: { width: 172 } }]));
    assert.equal(Number(svg.getAttribute('viewBox').split(' ')[2]), 172);
    assert.equal(getComputedStyle(svg.querySelector('.draft-plot-tick')).fontSize, '12px');
  } finally { await cleanup(); delete globalThis.ResizeObserver; }
});

test('narrow timeline preview wraps its date-axis title without overlapping year ticks', async () => {
  const { DraftEventTimeline } = await import('../src/components/draft-chart-plot.tsx');
  const timeline = Object.values(METRIC_CHART_EVIDENCE).find(e => e.timeline).timeline;
  let resize;
  globalThis.ResizeObserver = class { constructor(callback) { resize = callback; } observe() {} disconnect() {} };
  const cleanup = await mount(React.createElement(DraftEventTimeline, { timeline, preview: true }));
  try {
    await act(async () => resize([{ contentRect: { width: 172 } }]));
    const title = [...document.querySelectorAll('.draft-plot-axis-title')].at(-1);
    assert.ok(title.querySelectorAll('tspan').length >= 2);
    assert.equal(title.textContent, 'Publication / demonstration year');
    const ticks = [...document.querySelectorAll('.draft-plot-tick')];
    assert.ok(Number(title.getAttribute('y')) > Math.max(...ticks.map(t => Number(t.getAttribute('y')))) + 20);
  } finally { await cleanup(); delete globalThis.ResizeObserver; }
});

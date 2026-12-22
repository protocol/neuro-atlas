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

test('preview and initially empty modal visibly qualify source-bounded observations', () => {
  for (const plot of plots.filter(p => p.points.some(point => point.qualifier))) {
    for (const preview of [true, false]) {
      const dom = new JSDOM(renderToStaticMarkup(React.createElement(DraftChartPlot, { plot, preview })));
      if (!preview && ['largest-connectome-neurons', 'recording-hours'].includes(plot.id)) {
        const svg = dom.window.document.querySelector('.draft-plot-svg');
        assert.ok(svg.textContent.includes(plot.yLabel), 'Keep units visible');
        for (const point of plot.points.filter(p => p.qualifier)) {
          const label = svg.querySelector(`[data-study-label="${point.id}"]`);
          assert.ok(label, point.id);
          assert.ok(label.textContent.startsWith(point.label.split(' · ')[0].replace(/ training corpus$/, '')), point.id);
          assert.ok(label.textContent.includes(`${point.qualifier}${point.y.toLocaleString('en-US')}`), point.id);
        }
        dom.window.close();
        continue;
      }
      const note = dom.window.document.querySelector('[data-visible-qualifications]');
      assert.ok(note, `${plot.id}: qualification must not depend on inspection or opening sources`);
      assert.equal(note.closest('details, .draft-plot-inspector, [hidden]'), null);
      if (plot.points.every(p => p.qualifier === '≈')) {
        assert.match(note.textContent, /All plotted values are approximate \(≈\)/);
      } else {
        for (const point of plot.points.filter(p => p.qualifier)) {
          const entry = note.querySelector(`[data-qualified-observation="${point.id}"]`);
          assert.ok(entry, point.id);
          assert.ok(entry.textContent.includes(point.label), point.id);
          assert.ok(entry.textContent.includes(point.qualifier), point.id);
          const displayValue = plot.valueSignificantDigits ? Number(point.y.toPrecision(plot.valueSignificantDigits)) : point.y;
          assert.ok(entry.textContent.includes(displayValue.toLocaleString('en-US', { maximumFractionDigits: 12 })), point.id);
        }
        assert.ok(note.textContent.includes(plot.yLabel), 'Keep units visible');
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

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import { JSDOM } from 'jsdom';
import { renderToStaticMarkup } from 'react-dom/server';
import { FieldVelocityGraphDetail } from '../src/components/field-velocity-graph.tsx';
import { fieldVelocityGraph } from '../src/data/field-velocity-links.ts';
import { mount } from './modal-helpers.mjs';

globalThis.React = React;
const slug = 'bci-information-transfer-over-time';
const node = () => React.createElement(FieldVelocityGraphDetail, { entry: fieldVelocityGraph(slug), pageHeading: React.createElement('h1', null, 'BCI communication rates over time') });
const css = () => readFileSync('src/app/field-velocity/graph-page.css', 'utf8');

test('approved B uses a central minmax chart and neutral right inspector; hidden state really releases the rail', () => {
  const dom = new JSDOM(`<style>${css()}</style>${renderToStaticMarkup(node())}`, { pretendToBeVisual: true });
  try {
    const { document, getComputedStyle } = dom.window;
    const layout = document.querySelector('[data-deep-layout]');
    assert.equal(getComputedStyle(layout).display, 'grid', 'B is chart + right inspector, not the old merged evidence row');
    assert.match(getComputedStyle(layout).gridTemplateColumns, /minmax\(0,\s*1fr\).*20rem/);
    assert.equal(Number.parseFloat(getComputedStyle(document.querySelector('[data-graph-main]')).minWidth), 0);
    const inspector = document.querySelector('[data-graph-inspector]');
    assert.equal(getComputedStyle(inspector).position, 'sticky');
    inspector.hidden = true;
    layout.setAttribute('data-inspector-hidden', 'true');
    assert.equal(getComputedStyle(inspector).display, 'none');
    assert.equal(getComputedStyle(layout).gridTemplateColumns, 'minmax(0, 1fr)');
  } finally { dom.window.close(); }
});

test('narrow dedicated draft plots scroll locally with readable source-coordinate width', async () => {
  const observed = [];
  const original = globalThis.ResizeObserver;
  globalThis.ResizeObserver = class {
    constructor(callback) { this.callback = callback; }
    observe(el) { observed.push(el); this.callback([{ contentRect: { width: 240 }, target: el }]); }
    disconnect() {}
  };
  let cleanup;
  try {
    cleanup = await mount(node());
    const svg = document.querySelector('[data-graph-main] .draft-plot-svg');
    assert.ok(svg.closest('[data-inspector-plot-scroll]'), 'Wide plot stays inside its own keyboard-reachable scroller');
    assert.equal(svg.closest('[data-inspector-plot-scroll]').getAttribute('tabindex'), '0');
    assert.ok(Number(svg.getAttribute('viewBox').split(' ')[2]) >= 560, 'Do not crush axes into the 240px document');
    const dom = new JSDOM(`<style>${css()}</style>`);
    try {
      const rules = [...dom.window.document.styleSheets[0].cssRules];
      const narrow = rules.find(rule => rule.conditionText === '(max-width: 1199px)');
      assert.ok(narrow, 'Tablet and phone share the chart → evidence → related layout');
      const layoutRule = [...narrow.cssRules].find(rule => rule.selectorText === '.graph-deep-layout');
      assert.equal(layoutRule.style.getPropertyValue('grid-template-columns'), 'minmax(0, 1fr)');
      const railRule = [...narrow.cssRules].find(rule => rule.selectorText === '.graph-inspector');
      assert.equal(railRule.style.position, 'static');
      assert.equal(railRule.style.getPropertyValue('max-height'), 'none');
    } finally { dom.window.close(); }
  } finally { if (cleanup) await cleanup(); globalThis.ResizeObserver = original; }
});

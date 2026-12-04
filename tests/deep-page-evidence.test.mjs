import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React, { act } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import { FIELD_VELOCITY_GRAPHS, fieldVelocityGraph } from '../src/data/field-velocity-links.ts';
import { FieldVelocityGraphDetail } from '../src/components/field-velocity-graph.tsx';
import { GraphExportContext } from '../src/components/graph-export-context.ts';
import { mount, click } from './modal-helpers.mjs';

globalThis.React = React;
const inventory = JSON.parse(readFileSync(new URL('./fixtures/readable-atlas-urls.json', import.meta.url)));
const detail = (entry, dedicated = true) => React.createElement(FieldVelocityGraphDetail, {
  entry, ...(dedicated ? { pageHeading: React.createElement('h1', null, entry.title) } : {}),
});
const urls = root => [...new Set([...root.querySelectorAll('a[href^="https://"]')].map(a => a.href))].sort();
const science = root => ({
  rows: [...root.querySelectorAll('table tr')].map(row => ({ text: row.textContent, urls: urls(row) })),
  marks: [...root.querySelectorAll('svg, svg *')].filter(el => [...el.attributes].some(a => a.name.startsWith('data-'))).map(el => ({
    tag: el.tagName,
    attrs: [...el.attributes].filter(a => a.name.startsWith('data-') || ['cx', 'cy', 'r', 'd', 'points', 'viewBox', 'x', 'y'].includes(a.name)).map(a => [a.name, a.value]),
    text: el.textContent,
  })),
  events: [...root.querySelectorAll('[data-draft-event]')].map(el => [el.dataset.draftEvent, el.textContent, urls(el)]),
});

test('inspector coverage inventory is the frozen 25-identity public catalog', () => {
  assert.equal(inventory.length, 25);
  assert.deepEqual(FIELD_VELOCITY_GRAPHS.map(e => e.slug).sort(), inventory.map(e => e[1]).sort());
});

for (const [, slug] of inventory) {
  test(`${slug}: dedicated SSR retains the original scientific rows, marks and complete source URL set`, () => {
    const entry = fieldVelocityGraph(slug);
    const original = new JSDOM(renderToStaticMarkup(detail(entry, false)));
    const dedicated = new JSDOM(renderToStaticMarkup(detail(entry)));
    try {
      const baseline = original.window.document;
      const doc = dedicated.window.document;
      assert.deepEqual(science(doc), science(baseline), 'Layout cannot change source/scientific evidence');
      assert.deepEqual(urls(doc), urls(baseline), 'Every no-JS source link survives');
      assert.equal(doc.querySelectorAll('[data-graph-main]').length, 1);
      assert.equal(doc.querySelectorAll('[data-graph-inspector]').length, 1);
      assert.equal(doc.querySelectorAll('[data-chart-actions]').length, 1);
      assert.equal(doc.querySelectorAll('dialog').length, 0);
    } finally { original.window.close(); dedicated.window.close(); }
  });

  test(`${slug}: Chart/Data switch in place and the actual family point/source route stays usable`, async () => {
    const entry = fieldVelocityGraph(slug);
    const cleanup = await mount(detail(entry), '', win => win.history.replaceState({}, '', `/field-velocity/${slug}`));
    try {
      const rail = document.querySelector('[data-graph-inspector]');
      const main = document.querySelector('[data-graph-main]');
      const sources = rail.querySelector('[data-inspector-panel="sources"]');
      const method = rail.querySelector('[data-inspector-panel="method"]');
      const data = document.querySelector('[data-graph-data]');
      assert.equal(sources.hidden, false);
      assert.ok(sources.querySelector('a[href^="https://"]'), 'Sources is actual evidence, not an empty tab');
      assert.ok(method.textContent.trim().length > 20, 'Actual method, not a generic placeholder');
      assert.ok(data.querySelector('table, [data-draft-event]'), 'Original source data, not invented records');
      assert.equal(!!rail.querySelector('[data-inspector-point]'), false, 'Initial selection is empty');
      const citations = urls(data.querySelector('table') ?? data);
      const sourceUrls = new Set(urls(sources));
      for (const href of citations) assert.ok(sourceUrls.has(href), `Default Sources exposes actual observation citation: ${href}`);
      for (const name of ['method', 'sources']) {
        await click(rail.querySelector(`[data-inspector-tab="${name}"]`));
        const tab = rail.querySelector(`[data-inspector-tab="${name}"]`);
        assert.equal(tab.getAttribute('aria-selected'), 'true');
        assert.equal(document.getElementById(tab.getAttribute('aria-controls')).hidden, false);
      }
      const chart = main.querySelector('[data-graph-chart]');
      const views = [...main.querySelectorAll('[data-graph-view-tab]')];
      assert.deepEqual(views.map(tab => tab.textContent), ['Chart', 'Data']);
      assert.equal(views[0].getAttribute('aria-selected'), 'true');
      assert.equal(chart.hidden, false);
      assert.equal(data.hidden, true, 'Chart is the initial view');
      await click(views[1]);
      assert.equal(views[1].getAttribute('aria-selected'), 'true');
      assert.equal(chart.hidden, true, 'No chart above the active table');
      assert.equal(data.hidden, false);
      assert.equal(data.querySelectorAll('.mx-data > details').length, 0, 'No redundant family disclosure below Data');
      await click(views[0]);
      assert.equal(chart.hidden, false);
      assert.equal(data.hidden, true);
      const selectors = {
        draft: '[data-source-observation][tabindex="0"]', timeline: '[data-source-event][tabindex="0"]',
        citation: '[data-curve-point][tabindex="0"]', latency: '[data-curve-point][tabindex="0"]',
        participants: '[data-curve-point][tabindex="0"]', recording: '[data-curve-point][tabindex="0"]',
        publication: '[data-publication-mark][tabindex="0"]', trends: '[data-trend-point][tabindex="0"]',
      };
      const mark = main.querySelector(selectors[entry.graph.renderer]);
      assert.ok(mark, 'The real renderer has an inspectable mark');
      await act(async () => mark.dispatchEvent(new window.FocusEvent('focusin', { bubbles: true })));
      const point = rail.querySelector('[data-inspector-point]');
      assert.ok(point, 'The real mark owns the point destination');
      assert.equal(mark.getAttribute('aria-describedby'), point.id);
      assert.ok(point.querySelector('a[href^="https://"]'), 'Actual point citations are actionable');
      for (const href of urls(point)) assert.ok(sourceUrls.has(href), 'Point source belongs to this chart’s preexisting evidence');
      if (entry.graph.renderer === 'draft') {
        assert.equal(point.querySelector('strong').textContent, data.querySelector('tbody th').firstChild.textContent);
      } else if (entry.graph.renderer === 'timeline') {
        assert.equal(point.querySelector('strong').textContent, data.querySelector(`[data-draft-event="${mark.dataset.sourceEvent}"] strong`).textContent);
        assert.equal(point.querySelector('blockquote').textContent, data.querySelector(`[data-draft-event="${mark.dataset.sourceEvent}"] blockquote`).textContent);
      } else if (entry.target === 'publication-output') {
        assert.ok(point.textContent.includes(mark.dataset.year));
        assert.ok(point.textContent.includes('Neurotech papers'));
      } else if (entry.graph.renderer === 'trends') {
        assert.ok(point.textContent.includes(mark.dataset.date));
        assert.ok(point.textContent.includes(mark.dataset.term));
      } else assert.ok(point.textContent.includes(mark.getAttribute('aria-label')));
      assert.equal(!!document.querySelector('[role="tooltip"]'), false, 'No floating duplicate is left behind');
    } finally { await cleanup(); }
  });
}

test('offscreen export custody and component-only renders do not acquire the dedicated inspector', () => {
  const entry = fieldVelocityGraph('latency-compression');
  const node = React.createElement(GraphExportContext.Provider, { value: { url: 'https://atlas.example/field-velocity/latency-compression' } }, detail(entry));
  for (const rendered of [node, detail(entry, false)]) {
    const dom = new JSDOM(renderToStaticMarkup(rendered));
    try {
      assert.equal(dom.window.document.querySelectorAll('[data-graph-inspector]').length, 0);
      assert.equal(dom.window.document.querySelectorAll('[data-latency-pair]').length, 5);
      assert.equal(dom.window.document.querySelectorAll('[data-inspector-source]').length, 0);
    } finally { dom.window.close(); }
  }
});

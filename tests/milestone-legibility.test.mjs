import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import { MilestoneTimeline } from '../src/components/milestone-timeline.tsx';

globalThis.React = React;
const render = () => new JSDOM(renderToStaticMarkup(React.createElement(MilestoneTimeline)));

async function mount(t) {
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/' });
  const keys = ['window', 'document', 'ResizeObserver', 'requestAnimationFrame', 'cancelAnimationFrame', 'IS_REACT_ACT_ENVIRONMENT'];
  const original = new Map(keys.map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  // The continuous axis is sized from the scroller's visible width.
  let width = 1360;
  const observers = new Set();
  Object.defineProperty(dom.window.HTMLElement.prototype, 'clientWidth', { configurable: true, get() { return this.matches('.milestone-year-scroll') ? width : 0; } });
  Object.assign(globalThis, {
    window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true,
    requestAnimationFrame: callback => setTimeout(callback, 0), cancelAnimationFrame: clearTimeout,
    ResizeObserver: class {
      constructor(callback) { this.callback = callback; observers.add(this); }
      observe() {}
      disconnect() { observers.delete(this); }
    },
  });
  const root = createRoot(document.getElementById('root'));
  t.after(async () => {
    await act(async () => root.unmount());
    for (const [key, descriptor] of original) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key];
    }
    dom.window.close();
  });
  await act(async () => root.render(React.createElement(MilestoneTimeline)));
  return {
    doc: dom.window.document,
    click: async el => act(async () => el.click()),
    resize: async next => act(async () => {
      width = next;
      for (const observer of [...observers]) observer.callback([]);
      await new Promise(resolve => setTimeout(resolve, 5));
    }),
  };
}

test('folded and resized plots repack full-size logos without shifting their date centers', async t => {
  const { doc, click, resize } = await mount(t);
  const plot = () => doc.querySelector('.cursor-crosshair');
  const plotWidth = () => parseFloat(doc.querySelector('[data-milestone-frame]').style.width) - 56;
  const marks = () => [...plot().querySelectorAll('a[aria-label]')];
  const dates = () => marks().map(el => [el.getAttribute('aria-label'), el.style.left]);
  const originalDates = dates();
  const originalHeight = parseFloat(plot().style.height);
  await click(doc.querySelector('button[aria-label="Fold side panel"]'));
  await resize(800);
  assert.deepEqual(dates(), originalDates, 'Repacking must not nudge any actual date');
  const rows = new Map();
  for (const mark of marks()) {
    assert.equal(mark.style.height, '34px', 'Categorical brand tokens remain 34px');
    const row = mark.style.top;
    if (!rows.has(row)) rows.set(row, []);
    rows.get(row).push(parseFloat(mark.style.left) / 100 * plotWidth());
  }
  for (const positions of rows.values()) {
    positions.sort((a, b) => a - b);
    for (let i = 1; i < positions.length; i++) assert.ok(positions[i] - positions[i - 1] >= 38 - 1e-8, `Logo tokens overlap at ${positions[i - 1]} / ${positions[i]}`);
  }
  assert.ok(parseFloat(plot().style.height) > originalHeight, 'Extra packed rows must expand the lane height');
  await resize(1360);
  assert.deepEqual(dates(), originalDates);
  assert.equal(parseFloat(plot().style.height), originalHeight);
});

test('expanded Clinical subcategory legend wraps within the available width', async t => {
  const { doc, click } = await mount(t);
  const button = [...doc.querySelectorAll('button[aria-expanded]')].find(el => el.textContent.startsWith('Clinical'));
  await click(button);
  assert.equal(button.getAttribute('aria-expanded'), 'true');
  assert.match(button.parentElement.className, /flex-wrap/);
  assert.match(button.parentElement.className, /w-full/);
  const sub = doc.querySelector('button[aria-pressed]');
  assert.match(sub.parentElement.className, /flex-wrap/);
  assert.match(sub.parentElement.parentElement.className, /min-w-0/);
});

test('month and year labels sit at their exact dates on the one continuous axis', () => {
  const dom = render();
  const doc = dom.window.document;
  const start = Date.UTC(2024, 0, 1), end = Date.UTC(2026, 11, 31);
  const pct = t => (t - start) / (end - start) * 100;
  const labels = [...doc.querySelectorAll('[data-milestone-plot] div')].filter(el => el.childElementCount === 0 && /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)$/.test(el.textContent));
  assert.ok(labels.length >= 24, 'months across all three years are labeled');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  for (const label of labels) {
    const left = parseFloat(label.parentElement.style.left);
    const match = [2024, 2025, 2026].flatMap(y => months.map((m, i) => [m, pct(Date.UTC(y, i, 1))])).find(([m, p]) => m === label.textContent && Math.abs(p - left) < 1e-9);
    assert.ok(match, `${label.textContent} label sits on the first of its month`);
    assert.match(label.className, /-translate-x-1\/2/);
  }
  const years = [...doc.querySelectorAll('[data-milestone-year]')];
  assert.deepEqual(years.map(el => Number(el.getAttribute('data-milestone-year'))), [2024, 2025, 2026]);
  for (const year of years) {
    assert.equal(parseFloat(year.style.left), pct(Date.UTC(Number(year.getAttribute('data-milestone-year')), 0, 1)));
    assert.doesNotMatch(year.lastElementChild.className, /-translate-x-1\/2/, 'year text anchors inside the plot');
  }
  dom.window.close();
});

test('every plotted year has a focus control in the overview above the lanes', () => {
  const dom = render();
  const years = [...dom.window.document.querySelectorAll('button[aria-label^="Focus "]')];
  assert.deepEqual(years.map(el => el.getAttribute('aria-label').slice(6, 10)), ['2024', '2025', '2026']);
  for (const year of years) {
    assert.ok(year.closest('[data-milestone-overview]'), 'year controls live in the overview strip');
    assert.match(year.textContent, /\d+ events/);
  }
  assert.ok(dom.window.document.querySelector('.milestone-year-scroll [data-milestone-plot]'), 'the plot scrolls locally');
  dom.window.close();
});

test('milestone labels use at least 12px neutral type instead of tiny faint or colored text', () => {
  const dom = render();
  const elements = [...dom.window.document.querySelectorAll('[class]')];
  assert.deepEqual(elements.filter(el => /text-\[(9|10|11)px\]|text-faint/.test(el.className)).map(el => el.textContent), []);
  const capitalHeading = elements.find(el => el.tagName === 'SPAN' && el.textContent === 'Capital' && el.parentElement.style.background);
  assert.equal(capitalHeading.style.color, '');
  assert.match(capitalHeading.className, /text-foreground/);
  dom.window.close();
});

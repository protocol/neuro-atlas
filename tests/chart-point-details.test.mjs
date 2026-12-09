import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React, { act } from 'react';
import { PerformanceCurves } from '../src/components/performance-curves.tsx';
import { PaceReadings } from '../src/components/pace-readings.tsx';
import { GoogleTrends } from '../src/components/google-trends.tsx';
import { MilestoneTimeline } from '../src/components/milestone-timeline.tsx';
import { selectPerformance, selectPace } from '../src/lib/field-velocity/performance.ts';
import { mount } from './modal-helpers.mjs';
import { liveMilestones } from './helpers/milestone-props.mjs';

globalThis.React = React;
const feed = JSON.parse(readFileSync('src/data/field-velocity/neurotech.snapshot.json', 'utf8'));
const provenance = JSON.parse(readFileSync('src/data/field-velocity/neurotech.snapshot.json.provenance.json', 'utf8'));
const performanceIds = ['simultaneously-recorded-neurons', 'tissue-mapped', 'neural-recording-hours'];

for (const id of [...performanceIds, 'idea_vintage', 'latency_compression']) {
  test(`${id}: source popup starts absent and preserves focus/hover inspection without a below-chart box`, async () => {
    const node = performanceIds.includes(id)
      ? React.createElement(PerformanceCurves, { data: selectPerformance(feed), provenance })
      : React.createElement(PaceReadings, { data: selectPace(feed) });
    const cleanup = await mount(node, `#${id}`);
    try {
      const dialog = document.querySelector('dialog[open]');
      const [a, b] = dialog.querySelectorAll('[data-curve-point]');
      const sources = [...dialog.querySelectorAll('a[href^="http"]')].map(link => link.href);
      const description = () => dialog.querySelector('[data-point-description]')?.textContent ?? '';
      assert.ok(!dialog.querySelector('.pc-point-readout'), 'Retire the reserved gray panel');
      assert.ok(!dialog.querySelector('[data-point-tooltip]'), 'No point or placeholder before interaction');
      assert.equal(a.getAttribute('aria-describedby'), null);
      assert.ok(sources.length, 'Source links are available without inspecting a point');

      await act(async () => a.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })));
      assert.equal(description(), '', 'Layout-only mouseover never preselects');
      await act(async () => a.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: 60, clientY: 80 })));
      assert.equal(description(), a.getAttribute('aria-label'));
      assert.equal(a.getAttribute('aria-describedby'), dialog.querySelector('[data-point-tooltip]').id);
      await act(async () => b.focus());
      assert.equal(description(), b.getAttribute('aria-label'), 'Keyboard focus retains priority over hover');
      await act(async () => b.blur());
      assert.equal(description(), a.getAttribute('aria-label'), 'Pointer inspection resumes after blur');
      await act(async () => {
        a.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: document.body }));
        await new Promise(resolve => setTimeout(resolve, 350));
      });
      assert.equal(description(), '', 'Transient source popup dismisses after pointer leaves');
      assert.equal(a.getAttribute('aria-describedby'), null);
      assert.equal(b.getAttribute('aria-describedby'), null);
      assert.ok(!dialog.querySelector('[data-point-tooltip]'));
      assert.deepEqual([...dialog.querySelectorAll('a[href^="http"]')].map(link => link.href), sources);
    } finally { await cleanup(); }
  });
}

for (const id of ['neurotech', 'neuralink']) {
  test(`${id}: Trends has no detached latest-week summary and preserves exact values on points and in the table`, async () => {
    const cleanup = await mount(React.createElement(GoogleTrends), `#google-trends-${id}`);
    try {
      const dialog = document.querySelector('dialog[open]');
      assert.equal(dialog.querySelector('[role="tooltip"], .pc-point-readout, .draft-plot-inspector'), null);
      const group = JSON.parse(readFileSync('public/data/google-trends/bundled-20261106/google-trends.json', 'utf8')).groups.find(group => group.id === id);
      const latest = group.rows.filter(row => !row.partial).at(-1);
      assert.ok(dialog.querySelector('[data-trends-latest], .gt-latest') === null, 'No orphan latest-value paragraph');
      assert.doesNotMatch(dialog.textContent, /Latest complete week/);
      const row = dialog.querySelector(`[data-trends-row="${latest.date}"]`);
      assert.deepEqual([...row.querySelectorAll('td')].slice(0, -1).map(cell => cell.textContent), latest.displayValues);
      for (const [index, term] of group.terms.entries()) {
        const point = [...dialog.querySelectorAll('[data-trend-point]')].find(point => point.dataset.date === latest.date && point.dataset.term === term);
        if (latest.values[index] === null) { assert.equal(point, undefined); continue; }
        assert.equal(Number(point.dataset.value), latest.values[index]);
        assert.equal(point.getAttribute('aria-label'), `${latest.date} · ${term}: ${latest.displayValues[index]}`);
      }
      assert.ok(dialog.querySelector('[data-trend-point] title'), 'Existing native point hover information remains');
      assert.equal(dialog.querySelector('a[href^="https://trends.google.com/"]').href, group.sourceUrl);
    } finally { await cleanup(); }
  });
}

test('milestone tooltip is absent until hover; source navigation and exit stay unchanged', async () => {
  const cleanup = await mount(React.createElement(MilestoneTimeline, { milestones: liveMilestones }));
  try {
    assert.equal(document.querySelector('.fixed.w-72'), null);
    const point = document.querySelector('.milestone-year-scroll a[aria-label][href]');
    const href = point.href;
    await act(async () => point.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })));
    const tooltip = document.querySelector('.fixed.w-72');
    assert.ok(tooltip.textContent.includes(point.getAttribute('aria-label').split(' — ')[0]));
    assert.match(tooltip.textContent, /Open source ↗/);
    let navigates = false;
    point.addEventListener('click', event => { navigates = !event.defaultPrevented; event.preventDefault(); }, { once: true });
    await act(async () => point.click());
    assert.equal(navigates, true);
    assert.equal(point.href, href);
    await act(async () => point.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: document.body })));
    assert.equal(document.querySelector('.fixed.w-72'), null);
  } finally { await cleanup(); }
});

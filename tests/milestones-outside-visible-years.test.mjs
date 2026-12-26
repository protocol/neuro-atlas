import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import { MilestoneTimeline } from '../src/components/milestone-timeline.tsx';
import { mount, click } from './modal-helpers.mjs';

globalThis.React = React;
// Use the real inventory, without replacing/mutating data or importing finance fixtures.
const rows = JSON.parse(readFileSync(new URL('../src/data/milestones.json', import.meta.url), 'utf8'));
const visibleYears = [2024, 2025, 2026];
const historical = rows.filter(row => row.date && !visibleYears.includes(Number(row.date.slice(0, 4))));
const plottedOnAxis = rows.filter(row => row.date && visibleYears.includes(Number(row.date.slice(0, 4))) && row.datePrecision === 'day');

// The continuous timeline covers Jan 1, 2024 – Dec 31, 2026. Earlier dated
// records stay in the source data (and their source context), but the
// Milestones page no longer lists them in a separate shelf.
function assertHistoricalOffPage() {
  assert.equal(document.querySelector('[data-milestone-outside-years]'), null, 'No before-2024 shelf');
  for (const row of historical) {
    assert.equal(document.querySelectorAll(`.milestone-year-scroll a[href="${row.sourceUrl}"]`).length, 0, 'Historical record is not plotted');
    assert.equal(document.querySelectorAll(`[data-milestone-period-records] a[href="${row.sourceUrl}"]`).length, 0, 'Historical record is not a period record');
    assert.equal(document.querySelectorAll(`a[aria-label$="(date unknown)"][href="${row.sourceUrl}"]`).length, 0, 'A known date must never appear under Date unknown');
  }
}

test('records dated before the axis stay dated in the data and off the continuous 2024–2026 timeline', async t => {
  for (const date of ['2019-08-26', '2022-09-24']) {
    assert.ok(historical.some(row => row.company === 'Neuracle' && row.date === date), `Actual Neuracle historical record ${date}`);
  }
  const cleanup = await mount(React.createElement(MilestoneTimeline));
  t.after(cleanup);
  assertHistoricalOffPage();
  assert.equal(document.querySelectorAll('.milestone-year-scroll a').length, plottedOnAxis.length, 'Every day-dated 2024–2026 record is on the one axis');

  for (const year of visibleYears) {
    await click(document.querySelector(`[data-milestone-overview] button[aria-label^="Focus ${year}:"]`));
    assertHistoricalOffPage();
    assert.equal(document.querySelectorAll('.milestone-year-scroll a').length, plottedOnAxis.length, 'Focusing a year moves the view; it does not drop other years');
  }
  const unknown = rows.filter(row => !row.date);
  assert.equal(document.querySelectorAll('a[aria-label$="(date unknown)"]').length, unknown.length, 'Unknown-date shelf keeps genuinely undated records only');
  for (const row of unknown) {
    assert.ok([...document.querySelectorAll('a[aria-label$="(date unknown)"]')].some(card => card.getAttribute('href') === row.sourceUrl));
  }

  const scopeButton = label => [...document.querySelectorAll('button')].find(button => button.textContent.startsWith(label));
  await click(scopeButton('BCI only'));
  assertHistoricalOffPage();
  assert.equal(document.querySelectorAll('.milestone-year-scroll a').length, plottedOnAxis.filter(row => row.scope === 'bci').length);
  await click(scopeButton('All neurotech'));
  assert.equal(scopeButton('All neurotech').querySelector('.tnum').textContent, String(rows.length), 'The tracked-event total still counts every source record');
});

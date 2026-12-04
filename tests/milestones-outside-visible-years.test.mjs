import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React, { act } from 'react';
import { MilestoneTimeline } from '../src/components/milestone-timeline.tsx';
import { mount, click } from './modal-helpers.mjs';
import { liveMilestones } from './helpers/milestone-props.mjs';

globalThis.React = React;
// Use the real inventory, without replacing/mutating data or importing finance fixtures.
const rows = JSON.parse(readFileSync(new URL('../src/data/milestones.json', import.meta.url), 'utf8'));
const visibleYears = [2024, 2025, 2026];
const historical = rows.filter(row => row.date && !visibleYears.includes(Number(row.date.slice(0, 4))));
const shelf = () => document.querySelector('section[data-milestone-outside-years][aria-label="Outside visible years"]');
const dateLabel = row => {
  const basis = { event: 'Event date', announcement: 'Announced', reported: 'Reported' }[row.dateBasis] ?? 'Date unverified';
  const date = row.datePrecision === 'year' ? row.date.slice(0, 4) : new Date(`${row.date}T00:00:00Z`).toLocaleDateString('en-US', {
    month: 'short', year: 'numeric', ...(row.datePrecision === 'day' ? { day: 'numeric' } : {}), timeZone: 'UTC',
  });
  return `${basis} ${date}`;
};

function assertRecords(expected) {
  if (!expected.length) {
    assert.equal(shelf(), null, 'No empty historical section when filters exclude every record');
    return;
  }
  assert.ok(shelf(), 'Dated historical milestones must remain accessible outside the plot years');
  assert.equal(shelf().querySelector('h3').textContent, 'Outside visible years');
  assert.equal(shelf().querySelectorAll('a').length, expected.length, 'One card per matching raw historical record');
  for (const row of expected) {
    const card = [...shelf().querySelectorAll('a')].find(element => element.getAttribute('href') === row.sourceUrl);
    assert.ok(card, `${row.company} ${row.date} retains its source link`);
    assert.ok(card.textContent.includes(`${row.company} · ${row.activity}`), 'Disclosed activity stays visible');
    assert.ok(card.textContent.includes(dateLabel(row)), 'Dated text is visible without opening a tooltip');
    assert.equal(card.getAttribute('aria-label'), `${row.company} — ${row.activity} · ${dateLabel(row)}`, 'Accessible name includes the actual date and its basis');
    assert.equal(document.querySelectorAll(`.milestone-year-scroll a[href="${row.sourceUrl}"]`).length, 0, 'Historical record is not also plotted');
    assert.equal(document.querySelectorAll(`[data-milestone-period-records] a[href="${row.sourceUrl}"]`).length, 0, 'Historical record is not also a focused-year period record');
    assert.equal(document.querySelectorAll(`a[aria-label$="(date unknown)"][href="${row.sourceUrl}"]`).length, 0, 'A known date must never appear under Date unknown');
  }
}

test('raw historical milestones stay dated and accessible across year, scope, stage, and subcategory filters', async t => {
  for (const date of ['2019-08-26', '2022-09-24']) {
    assert.ok(historical.some(row => row.company === 'Neuracle' && row.date === date), `Actual Neuracle historical record ${date}`);
  }
  const cleanup = await mount(React.createElement(MilestoneTimeline, { milestones: liveMilestones }));
  t.after(cleanup);
  assertRecords(historical);
  assert.ok(shelf().textContent.includes('Announced Aug 26, 2019'));
  assert.ok(shelf().textContent.includes('Event date Sep 24, 2022'));

  const first = shelf().querySelector('a');
  await act(async () => first.focus());
  const tooltip = document.querySelector('[data-milestone-detail]');
  assert.ok(tooltip, 'Historical cards reuse the keyboard-accessible detail tooltip');
  assert.equal(first.getAttribute('aria-describedby'), tooltip.id);
  assert.ok(tooltip.textContent.includes(dateLabel(historical[0])));
  assert.ok(tooltip.textContent.includes(historical[0].note));
  await act(async () => first.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
  assert.equal(document.querySelector('[data-milestone-detail]'), null);

  for (const year of visibleYears) {
    await click(document.querySelector(`.milestone-year-strip button[aria-label^="Focus ${year}:"]`));
    assert.equal(document.querySelector('.milestone-year-strip').children.length, 3, 'The 2024–2026 plot window is not expanded');
    assertRecords(historical);
    const plotted = rows.filter(row => row.date?.startsWith(String(year)) && row.datePrecision === 'day');
    assert.equal(document.querySelectorAll('.milestone-year-scroll a').length, plotted.length, 'Only the existing focused-year records are plotted');
  }
  const unknown = rows.filter(row => !row.date);
  assert.equal(document.querySelectorAll('a[aria-label$="(date unknown)"]').length, unknown.length, 'Unknown-date shelf keeps genuinely undated records only');
  for (const row of unknown) {
    assert.ok([...document.querySelectorAll('a[aria-label$="(date unknown)"]')].some(card => card.getAttribute('href') === row.sourceUrl));
  }

  const scopeButton = label => [...document.querySelectorAll('button')].find(button => button.textContent.startsWith(label));
  await click(scopeButton('BCI only'));
  const bciHistorical = historical.filter(row => row.scope === 'bci');
  assertRecords(bciHistorical);
  assert.equal(document.querySelectorAll('.milestone-year-scroll a').length,
    rows.filter(row => row.scope === 'bci' && row.date?.startsWith('2026') && row.datePrecision === 'day').length);

  const capital = [...document.querySelectorAll('button[aria-expanded]')].find(button => button.textContent.startsWith('Capital'));
  await click(capital); // Open only; keep selections.
  assertRecords(bciHistorical);
  await click(capital); // Clear the stage.
  assertRecords(bciHistorical.filter(row => row.stage !== 'capital'));
  const panel = document.getElementById(capital.getAttribute('aria-controls'));
  const seriesA = [...panel.querySelectorAll('button[aria-pressed]')].find(button => button.textContent.startsWith('Series A'));
  await click(seriesA);
  assertRecords(bciHistorical.filter(row => row.stage !== 'capital' || row.activity.split('/').some(token => token.trim() === 'Series A')));
  await click(seriesA);
  assertRecords(bciHistorical.filter(row => row.stage !== 'capital'));
  await click(capital); // Restore the stage.
  assertRecords(bciHistorical);
  await click(scopeButton('All neurotech'));
  assertRecords(historical);
  assert.equal(scopeButton('All neurotech').querySelector('.tnum').textContent, String(rows.length), 'Historical shelf does not inflate the tracked-event total');
});

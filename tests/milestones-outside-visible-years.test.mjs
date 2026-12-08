import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import { MilestoneTimeline } from '../src/components/milestone-timeline.tsx';
import { mount, click } from './modal-helpers.mjs';

globalThis.React = React;
const rows = JSON.parse(readFileSync(new URL('../src/data/milestones.json', import.meta.url), 'utf8'));
const years = [2024, 2025, 2026];
const findButton = label => [...document.querySelectorAll('button')].find(button => button.textContent.startsWith(label));

function assertSectionsAbsent() {
  assert.doesNotMatch(document.body.textContent, /Period-level records|Outside visible years/);
}

function linksIn(selector) {
  return [...document.querySelectorAll(selector)].map(link => [link.getAttribute('aria-label'), link.getAttribute('href')]);
}

function assertPlot(year, scope) {
  const expected = rows.filter(row => row.date?.startsWith(`${year}-`) && row.datePrecision === 'day'
    && (scope === 'all' || row.scope === scope));
  assert.deepEqual(linksIn('[data-milestone-plot] a').sort(),
    expected.map(row => [`${row.company} — ${row.activity}`, row.sourceUrl]).sort());
}

test('the Milestones page omits the two supplemental record sections in every year and scope', async t => {
  const cleanup = await mount(React.createElement(MilestoneTimeline));
  t.after(cleanup);
  // Make sure the real records that used to populate these sections are loaded.
  assert.ok(rows.some(row => row.slug === 'neuracle' && row.date === '2022-09-24'));
  assert.ok(rows.some(row => row.slug === 'precision-neuroscience' && row.date === '2026-02-01' && row.datePrecision === 'month'));
  for (const scope of ['all', 'bci']) {
    await click(findButton(scope === 'all' ? 'All neurotech' : 'BCI only'));
    for (const year of years) {
      const yearButton = document.querySelector(`.milestone-year-strip button[aria-label^="Focus ${year}:"]`);
      if (yearButton) await click(yearButton);
      for (const layout of ['Detail', 'Fit year']) {
        const button = [...document.querySelectorAll('[aria-label="Timeline layout"] button')]
          .find(button => button.textContent === layout);
        await click(button);
        assert.equal(button.getAttribute('aria-pressed'), 'true');
        assertSectionsAbsent();
        assertPlot(year, scope);
        assert.equal(document.querySelector('.milestone-year-strip').children.length, years.length);
      }
    }
  }
});

test('genuinely undated records keep their own links; the tracked record count is unchanged', async t => {
  const cleanup = await mount(React.createElement(MilestoneTimeline));
  t.after(cleanup);
  const yearButton = document.querySelector('.milestone-year-strip button[aria-label^="Focus 2026:"]');
  if (yearButton) await click(yearButton);
  const undated = rows.filter(row => !row.date);
  assert.deepEqual(linksIn('a[aria-label$="(date unknown)"]').sort(),
    undated.map(row => [`${row.company} — ${row.activity} (date unknown)`, row.sourceUrl]).sort());
  assert.equal(findButton('All neurotech').querySelector('.tnum').textContent, String(rows.length));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import { MilestoneTimeline } from '../src/components/milestone-timeline.tsx';
import { parseCsv } from '../scripts/lib/funding-index.mjs';

const milestones = JSON.parse(readFileSync(new URL('../src/data/milestones.json', import.meta.url)));
const leadershipSource = 'https://science.xyz/news/leadership-shahida/';
const canonical = parseCsv(readFileSync(new URL('../data/market-memo-q1-2026/milestones.csv', import.meta.url), 'utf8'));

test('Notables 63 excludes the Science president appointment from canonical and generated milestones', () => {
  assert.equal(canonical.filter(row => row.source_url === leadershipSource || (row.nf_slug === 'science-corp' && row.date === '2026-09-17' && row.activity === 'leadership')).length, 0, 'No Science appointment in the canonical timeline');
  assert.equal(milestones.filter(row => row.sourceUrl === leadershipSource || (row.slug === 'science-corp' && row.date === '2026-09-17' && row.activity === 'leadership')).length, 0, 'No Science appointment in the generated timeline');
});

test('Notables 63 timeline hides the leadership marker and still renders the other selected milestones', () => {
  const dom = new JSDOM(renderToStaticMarkup(React.createElement(MilestoneTimeline)));
  try {
    const frame = dom.window.document.querySelector('[aria-label^="2026 timeline."]');
    assert.ok(frame, '2026 timeline frame');
    assert.equal(frame.querySelectorAll(`a[href="${leadershipSource}"]`).length, 0, 'No rendered Science appointment marker');
    for (const [slug, date, activity] of [
      ['neuracle', '2026-09-01', 'sales'], ['neurosoft-bioelectronics', '2026-09-24', 'partner'],
      ['axoft', '2026-11-19', 'research'], ['paradromics', '2026-11-23', 'partner'], ['neuralink', '2026-11-25', 'IDE'],
    ]) {
      const rows = milestones.filter(row => row.slug === slug && row.date === date && row.activity === activity);
      assert.equal(rows.length, 1, `${slug} ${date} ${activity}`);
      const shelf = slug === 'neuracle' ? dom.window.document.querySelector('[aria-label="Period-level records"]') : frame;
      assert.ok(shelf, `${slug} is in the correct precision section`);
      assert.equal(shelf.querySelectorAll(`a[href="${rows[0].sourceUrl}"]`).length, 1, rows[0].sourceUrl);
    }
  } finally {
    dom.window.close();
  }
});

test('Notables 63 keeps Neuracle disclosed sales in the commercial lane only', () => {
  const neuracle = milestones.filter(row => row.slug === 'neuracle' && row.date === '2026-09-01');
  assert.equal(neuracle.length, 1);
  assert.equal(neuracle[0].activity, 'sales');
  assert.match(neuracle[0].note, /13 .*sold/);
  assert.match(neuracle[0].note, /8 implanted/);
  assert.match(neuracle[0].note, /disclosure/);
  assert.equal(neuracle[0].sourceUrl, 'https://static.sse.com.cn/stock/disclosure/announcement/c/202609/002198_20260929_9IJE.pdf#page=137');
  for (const row of neuracle) {
    assert.equal(row.stage, 'commercial');
    assert.equal(row.amountUsdM, null);
    assert.equal(row.datePrecision, row.slug === 'neuracle' ? 'month' : 'day');
    assert.equal(row.scope, 'bci');
    assert.equal(funding.rounds.filter(round => round.announcedOn === row.date && ['science-corporation','neuracle-technology'].includes(round.companySlug)).length, 0);
  }
});

const funding = JSON.parse(readFileSync(new URL('../src/data/funding-index.json', import.meta.url)));

test('Notables 63 adds the dated Neurosoft–Mila partnership without inventing funding or clinical approval', () => {
  const rows = milestones.filter(row => row.slug === 'neurosoft-bioelectronics' && row.date === '2026-09-24');
  assert.equal(rows.length, 1);
  const row = rows[0];
  assert.equal(row.activity, 'partner');
  assert.equal(row.stage, 'commercial');
  assert.equal(row.datePrecision, 'day');
  assert.equal(row.scope, 'bci');
  assert.equal(row.amountUsdM, null);
  assert.equal(row.sourceUrl, 'https://mila.quebec/en/news/neurosoft-bioelectronics-partners-with-mila-to-advance-ai-powered-brain-computer-interfaces');
  assert.match(row.note, /Mila/);
  assert.match(row.note, /cortical foundation model/);
  assert.equal(milestones.filter(row => row.slug === 'precision-neuroscience' && row.date === '2026-09-24' && row.stage === 'capital').length, 1);
  assert.equal(funding.rounds.filter(row => row.companySlug === 'precision-neuroscience' && row.announcedOn === '2026-09-24').length, 1);
});

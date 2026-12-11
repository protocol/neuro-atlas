import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';

import { MilestoneSourceContext } from '../src/components/milestone-source-context.tsx';
import { MilestoneTimeline } from '../src/components/milestone-timeline.tsx';
import { sha256 } from '../scripts/qa/build-reviewed-delta.mjs';
import { ACQUISITION_DELTA, rewindAcquisitionFile } from './helpers/neuromodulation-acquisition-delta.mjs';

const readData = file => JSON.parse(readFileSync(new URL(`../src/data/${file}.json`, import.meta.url), 'utf8'));
const filings = [
  { company: 'Noctrix Health', buyer: 'ResMed', amount: 335, date: '2026-06-01', source: 'https://investor.resmed.com/sec-filings/content/0000943819-26-000047/rmd-20260630.htm#f-1457-1' },
  { company: 'SPR Therapeutics', buyer: 'Medtronic', amount: 654, date: '2026-07-16', source: 'https://www.sec.gov/Archives/edgar/data/1613103/000162828026076741/mdt-20261030.htm' },
];
globalThis.React = React;

for (const { company, buyer, amount, date, source } of filings) {
  test(`${company} appears once at close in Neuro Atlas Milestones, not as financing`, () => {
    const records = readData('milestones').filter(row => row.company === company);
    assert.equal(records.length, 1, `One completed ${company} transaction`);
    const [row] = records;
    const activity = `$${amount}m acquisition`;
    assert.deepEqual([row.activity, row.stage, row.scope, row.amountUsdM, row.date, row.dateBasis, row.datePrecision, row.sourceUrl],
      [activity, 'commercial', 'broader', amount, date, 'event', 'day', source]);

    assert.ok(row.note.includes(buyer));
    assert.ok(readData('methodology-sources').disclosures.some(([url]) => url === source), 'Primary filing is in the source directory');
    const timeline = new JSDOM(renderToStaticMarkup(React.createElement(MilestoneTimeline)));
    const detail = new JSDOM(renderToStaticMarkup(React.createElement(MilestoneSourceContext, { source })));
    try {
      const markers = timeline.window.document.querySelectorAll(`.milestone-year-scroll a[aria-label="${company} — ${activity}"]`);
      assert.equal(markers.length, 1, 'One marker in the default 2026 plot');
      assert.equal(markers[0].getAttribute('href'), source);
      assert.equal(detail.window.document.querySelector('time')?.dateTime, date);
      assert.match(detail.window.document.querySelector('time')?.parentElement?.textContent ?? '', /Event date/);
    } finally {
      timeline.window.close();
      detail.window.close();
    }
  });
}

test('the reviewed acquisitions add two records and two citations without replacing any prior entries', () => {
  assert.equal(ACQUISITION_DELTA.baselineSha, '93e284bd2983a747a79ebb72d483f8e934cce084');
  assert.deepEqual(ACQUISITION_DELTA.files.map(({ path }) => path), [
    'data/market-memo-q1-2026/milestones.csv', 'src/data/milestones.json', 'src/data/methodology-sources.json',
  ]);
  for (const entry of ACQUISITION_DELTA.files) {
    const raw = readFileSync(new URL(`../${entry.path}`, import.meta.url), 'utf8');
    assert.equal(entry.delta.changes.length, 1, entry.path);
    assert.deepEqual(entry.delta.changes[0].edits.map(edit => [edit.before.length, edit.after.length]), [[0, 2]], entry.path);
    const prior = rewindAcquisitionFile(raw, entry.path, true);
    assert.equal(sha256(prior), entry.beforeSha256, entry.path);
    assert.equal(rewindAcquisitionFile(prior, entry.path, true), prior);
    assert.throws(() => rewindAcquisitionFile(raw.replace('Noctrix Health', 'Noctrix Health (edited)'), entry.path), assert.AssertionError);
  }
});

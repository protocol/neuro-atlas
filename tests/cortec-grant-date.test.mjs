import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import { parseCsv } from '../scripts/lib/funding-index.mjs';
import { MilestoneSourceContext } from '../src/components/milestone-source-context.tsx';
import { MilestoneTimeline } from '../src/components/milestone-timeline.tsx';
import { projectCurrentKaonRows } from './helpers/kaon-milestone-current.mjs';
const load = file => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8'));
const evidence = load('../data/market-memo-q1-2026/sources/cortec-bic-one-20261130.json');
const baseline = load('./fixtures/cortec-grant-before-20261130.json');
const rows = load('../src/data/milestones.json');
const record = rows.find(row => row.sourceUrl === baseline.sourceUrl);
globalThis.React = React;

test('CorTec BIC ONE uses the documented grant-agreement signature date, not project or page dates', () => {
  assert.equal(evidence.fields.id, '190118958');
  assert.equal(evidence.fields.ecSignatureDate, '2023-04-06');
  assert.equal(evidence.coordinator.legalName, 'CORTEC GMBH');
  assert.equal(evidence.coordinator.attributes.netEcContribution, '2500000');
  assert.equal(record.date, evidence.fields.ecSignatureDate);
  assert.equal(record.datePrecision, 'day');
  assert.equal(record.dateBasis, 'event');
  assert.equal(record.activity, 'grant');
  assert.equal(record.amountUsdM, null, 'No new USD conversion or financing is invented');
  assert.match(record.note, /grant agreement.*signed.*April 6, 2023/i);
  assert.match(record.note, /payment.*undisclosed/i);
  assert.doesNotMatch(record.note, /undated shelf|no financing date is established|dates are unresolved/);
  const canonical = parseCsv(readFileSync(new URL('../data/market-memo-q1-2026/milestones.csv', import.meta.url), 'utf8')).find(row => row.source_url === baseline.sourceUrl);
  assert.equal(canonical.date, record.date);
  assert.equal(canonical.date_basis, record.dateBasis);
  assert.equal(canonical.note, record.note);
});

test('the exact-source link shows the signed date as a real time element with the signature qualification', () => {
  const dom = new JSDOM(renderToStaticMarkup(React.createElement(MilestoneSourceContext, {source: baseline.sourceUrl})));
  try {
    const context = dom.window.document.querySelector('#source-context');
    assert.equal(context.querySelector('time')?.getAttribute('datetime'), '2023-04-06');
    assert.match(context.textContent, /Event date Apr 6, 2023/);
    assert.match(context.textContent, /grant agreement.*signed/i);
    assert.doesNotMatch(context.textContent, /Date unverified/);
  } finally { dom.window.close(); }
});

test('the corrected 2023 grant stays dated and off the 2024–2026 timeline rather than being shown as undated', () => {
  // The continuous timeline starts on Jan 1, 2024; records dated earlier are
  // no longer listed on the Milestones page (their source context still is).
  const dom = new JSDOM(renderToStaticMarkup(React.createElement(MilestoneTimeline)));
  try {
    const links = [...dom.window.document.querySelectorAll('a')].filter(card => card.getAttribute('href') === baseline.sourceUrl);
    assert.equal(links.length, 0, 'A 2023 record is neither plotted nor shelved on the 2024–2026 timeline');
    assert.equal(dom.window.document.querySelector('[data-milestone-outside-years]'), null);
    assert.equal(record.date, '2023-04-06', 'The grant keeps its documented signing date');
  } finally { dom.window.close(); }
});

test('this correction changes no unrelated milestone, amount, source, order or accounting treatment', () => {
  const stable = value => Array.isArray(value) ? value.map(stable) : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(key => [key,stable(value[key])])) : value;
  const checkpoint = projectCurrentKaonRows(rows, 'src/data/milestones.json');
  const others = checkpoint.filter(row => row.sourceUrl !== baseline.sourceUrl);
  assert.equal(createHash('sha256').update(JSON.stringify(stable(others))).digest('hex'), baseline.otherRowsSha256);
  assert.equal(checkpoint.length, baseline.rowCount);
  const ignore = ({date, datePrecision, dateBasis, note, ...rest}) => rest;
  assert.deepEqual(ignore(record), ignore(baseline.before));
});

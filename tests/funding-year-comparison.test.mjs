import test from 'node:test';
import assert from 'node:assert/strict';
import React, { act } from 'react';
import { JSDOM } from 'jsdom';
import FundingPage from '../src/app/funding/page.tsx';

const bootstrap = new JSDOM('<!doctype html><body></body>');
globalThis.window = bootstrap.window;
globalThis.document = bootstrap.window.document;
const { mount } = await import('./modal-helpers.mjs');
bootstrap.window.close();
globalThis.React = React;

async function chooseYear(value) {
  const select = document.querySelector('#funding-comparison-year');
  assert.ok(select, 'the funding page exposes a native comparison year selector');
  await act(async () => {
    select.value = String(value);
    select.dispatchEvent(new window.Event('change', { bubbles: true }));
  });
}

function comparison() {
  const section = document.querySelector('#funding-by-year');
  assert.ok(section, 'the funding page exposes an annual comparison, not just the company timeline');
  return section;
}

test('the real Funding index can isolate a historical year, show its preceding year, and inspect the underlying records', async () => {
  const page = FundingPage.default ?? FundingPage;
  const cleanup = await mount(await page({}));
  try {
    assert.equal(comparison().querySelector('h2').textContent, 'Funding by year');
    await chooseYear(2025);
    const section = comparison();
    assert.match(section.textContent, /2024\$268M/);
    assert.match(section.textContent, /2025\$1\.09B/);
    assert.match(section.textContent, /\+307\.8% vs\. 2024/);
    assert.match(section.textContent, /partial public coverage/i);
    const rows = [...section.querySelectorAll('details[data-funding-source-year="2025"] li')];
    assert.equal(rows.length, 11);
    assert.equal(section.querySelector('[data-funding-market-context]'), null, '2026 market context stays with its own year');
    assert.ok(rows.every(row => row.querySelector('time')?.dateTime.startsWith('2025') && row.querySelector('a[href^="https://"]')));
    assert.ok(!rows.some(row => row.textContent.includes('Convertible notes')), 'held amounts are not part of the annual total');
    assert.ok(document.querySelector('[data-funding-toolbar]'), 'the existing company and investor views remain present');
    await chooseYear(2020);
    assert.match(section.textContent, /No indexed financing/);
    assert.match(section.textContent, /Comparison unavailable/);
    assert.equal(section.querySelectorAll('details[data-funding-source-year="2020"] li').length, 0);
  } finally { await cleanup(); }
});

test('2026 year-to-date compares the same calendar window and excludes amounts that cannot be assigned to a year', async () => {
  const { buildFundingYearComparisons } = await import('../src/lib/funding-year-comparison.ts');
  const data = JSON.parse(await import('node:fs').then(fs => fs.readFileSync(new URL('../src/data/funding-index.json', import.meta.url), 'utf8')));
  const comparisons = buildFundingYearComparisons(data, '2026-12-15');
  const latest = comparisons[0];
  assert.equal(latest.selected.year, 2026);
  assert.equal(latest.previous.year, 2025);
  assert.equal(latest.through, '2026-12-15');
  assert.equal(latest.selected.records.length, 21);
  assert.equal(latest.previous.records.length, 10);
  assert.ok(Math.abs(latest.selected.amountUsdM - (1865.537753239624 + 300 / 6.6701)) < 1e-9);
  assert.ok(Math.abs(latest.previous.amountUsdM - 1083.1521243857073) < 1e-9);
  assert.ok(!latest.selected.records.some(row => ['nia-therapeutics', 'kaon'].includes(row.companySlug)));
  assert.deepEqual(latest.selected.records.filter(row => row.companySlug === 'bci-sonics').map(row => row.stage), ['Pre-A']);
  assert.ok(!comparisons.flatMap(c => c.selected.records).some(row => row.dateBasis === 'unverified'));
  assert.equal(comparisons.find(c => c.selected.year === 2018).selected.records[0].datePrecision, 'month');
  assert.equal(comparisons.find(c => c.selected.year === 2020).change, null);
  assert.equal(comparisons.find(c => c.selected.year === 2021).change, null);
  assert.ok(comparisons[0].change > 0.7638 && comparisons[0].change < 0.7639);
  const { FundingYearComparison } = await import('../src/components/funding-year-comparison.tsx');
  const cleanup = await mount(React.createElement(FundingYearComparison, { comparisons, reviewedAsOf: data.summary.asOf }));
  try {
    assert.match(comparison().textContent, /\+76\.4% vs\. 2025/);
    assert.match(comparison().textContent, /Jan 1–Dec 15 in both years/);
    const previous = comparison().querySelector('details[data-funding-source-year="2025"]');
    assert.ok(previous, 'the actual prior-year denominator exposes its own sources');
    assert.equal(previous.querySelectorAll('li').length, 10);
    assert.ok([...previous.querySelectorAll('time')].every(t => t.dateTime <= '2025-12-15'));
    const current = comparison().querySelector('details[data-funding-source-year="2026"]');
    assert.equal(current.querySelectorAll('li').length, 21);
    const gestala = current.querySelector('a[href="https://www.gestala.com/news/32"]').closest('li');
    assert.match(gestala.textContent, /Over RMB 300m \(about \$45\.0m floor\)/);
  } finally { await cleanup(); }
});

test('a leap-day cutoff and coarse source dates do not shift or allocate a financing into the wrong window', async () => {
  const { buildFundingYearComparisons } = await import('../src/lib/funding-year-comparison.ts');
  const row = (announcedOn, datePrecision, amountUsdM) => ({ companySlug: 'fixture', announcedOn, datePrecision, amountUsdM, dateBasis: 'announcement', stage: 'Seed', sourceUrl: 'https://example.org/source' });
  const data = { companies: [{ slug: 'fixture', name: 'Fixture' }], rounds: [row('2024-02-29', 'day', 5), row('2024-03-01', 'day', 9), row('2023-02-01', 'month', 3), row('2023-03-01', 'month', 30)] };
  const [current] = buildFundingYearComparisons(data, '2024-02-29');
  assert.equal(current.selected.amountUsdM, 5);
  assert.equal(current.previous.amountUsdM, 3);
  const [midMonth] = buildFundingYearComparisons(data, '2024-02-15');
  assert.equal(midMonth.previous.amountUsdM, null, 'a month-only date cannot be counted by mid-month');
  assert.equal(midMonth.change, null);
});

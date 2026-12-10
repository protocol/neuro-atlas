import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { sha256 } from '../scripts/qa/build-reviewed-delta.mjs';
import { KAON_PRESENTATION_DELTA, rewindKaonPresentation } from './helpers/kaon-presentation-delta.mjs';
import { rewindNeoFile } from './helpers/neuracle-neo-delta.mjs';

const read = file => rewindNeoFile(readFileSync(new URL('../' + file, import.meta.url), 'utf8'), file, true);

test('each current Kaon presentation file matches the exact reviewed delta and restores the prior bytes', () => {
  assert.equal(KAON_PRESENTATION_DELTA.baselineSha, '167ee4a42c992c93214b9d511aa888d4d3126cc9');
  for (const entry of KAON_PRESENTATION_DELTA.files) {
    const raw = read(entry.path);
    assert.equal(sha256(raw), entry.afterSha256);
    assert.equal(sha256(rewindKaonPresentation(raw, entry.path, true)), entry.beforeSha256);
  }
});

test('Kaon’s identity, company-disclosed figure and copy leave all financing amounts, dates, and totals intact', () => {
  const i = 'src/data/funding-index.json', m = 'src/data/milestones.json';
  const fund = JSON.parse(read(i)), previousFund = JSON.parse(rewindKaonPresentation(read(i), i, true));
  assert.deepEqual(fund.rounds, previousFund.rounds);
  assert.deepEqual(fund.investors, previousFund.investors);
  assert.deepEqual(fund.summary, previousFund.summary);
  assert.deepEqual(fund.portfolioDisclosures, previousFund.portfolioDisclosures);
  assert.deepEqual(fund.companies.filter(({slug}) => slug !== 'echo-neurotech'), previousFund.companies.filter(({slug}) => slug !== 'echo-neurotech'));
  assert.deepEqual(fund.reportedTotals.filter(({companySlug}) => companySlug !== 'echo-neurotech'), previousFund.reportedTotals);
  assert.deepEqual(fund.companies.map(({slug}) => slug), previousFund.companies.map(({slug}) => slug));
  const actual = JSON.parse(read(m)), previous = JSON.parse(rewindKaonPresentation(read(m), m, true));
  const financingIdentity = rows => rows.map(({ company, activity, amountUsdM, date, dateBasis, datePrecision, sourceUrl }) => ({ company, activity, amountUsdM, date, dateBasis, datePrecision, sourceUrl }));
  assert.deepEqual(financingIdentity(actual), financingIdentity(previous));
  assert.throws(() => rewindKaonPresentation(read(m).replace('"amountUsdM": 265', '"amountUsdM": 266'), m), assert.AssertionError);
  const modified = structuredClone(fund);
  modified.reportedTotals.find(entry => entry.companySlug === 'echo-neurotech').amountUsdM = 266;
  assert.throws(() => rewindKaonPresentation(JSON.stringify(modified, null, 2), i), assert.AssertionError);
});

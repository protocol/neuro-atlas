import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { countedCapital } from '../src/lib/funding-capital.mjs';

const source = 'https://www.businesswire.com/news/home/20261209592296/en/Kaon-Emerges-From-Stealth-With-%24265-Million-to-Decipher-the-Brains-Neural-Code';
const readJson = (file) => JSON.parse(readFileSync(new URL(`../src/data/${file}`, import.meta.url), 'utf8'));

test('Kaon’s launch appears once in the BCI capital lane as a dated total-to-date disclosure', () => {
  const milestones = readJson('milestones.json');
  const kaon = milestones.filter((row) => row.sourceUrl === source);
  assert.equal(kaon.length, 1, 'One Kaon launch milestone must be generated');
  assert.deepEqual(kaon[0], {
    company: 'Kaon', slug: 'kaon', activity: '$265m raised to date', stage: 'capital', amountUsdM: 265,
    capitalTreatment: 'scope-unresolved', date: '2026-12-09', datePrecision: 'day', dateBasis: 'announcement',
    note: 'Kaon, formerly Echo Neurotechnologies, emerged from stealth with a speech-restoration interface in development. The company named Andreessen Horowitz (a16z) and UC Investments as lead investors. Individual round sizes and closing dates are undisclosed.',
    sourceUrl: source, logo: null, scope: 'bci',
  });
  assert.equal(countedCapital(kaon[0]), 0, 'Cumulative funding does not add to annual or cumulative financing');
  const history = milestones.filter(({ slug }) => slug === 'kaon');
  assert.deepEqual(history.map(({ company, date, amountUsdM }) => [company, date, amountUsdM]), [['Kaon', '2025-01-30', 50], ['Kaon', '2026-12-09', 265]], 'Echo and Kaon share one timeline identity');
  assert.equal(countedCapital(history[0]), 50, 'Preserve the earlier reported amount in 2025');
  assert.equal(milestones.some(({ slug }) => slug === 'echo-neurotech'), false, 'No duplicate Echo timeline identity');
  const index = readJson('funding-index.json');
  assert.equal(index.companies.filter(({ slug }) => slug === 'echo-neurotech' || slug === 'kaon').length, 1, 'One screened company');
  assert.equal(index.rounds.filter(({ companySlug }) => companySlug === 'echo-neurotech' || companySlug === 'kaon').length, 1, 'The separately indexed 2025 financing is unchanged');
  assert.equal(readJson('methodology-sources.json').disclosures.filter(([url]) => url === source).length, 1, 'The issuer disclosure is discoverable in the source directory');
});

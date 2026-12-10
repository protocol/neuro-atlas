import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { capitalExclusionLabel, countedCapital } from '../src/lib/funding-capital.mjs';

const source = 'https://www.businesswire.com/news/home/20261209592296/en/Kaon-Emerges-From-Stealth-With-%24265-Million-to-Decipher-the-Brains-Neural-Code';
const readJson = (file) => JSON.parse(readFileSync(new URL(`../src/data/${file}`, import.meta.url), 'utf8'));
const wordmark = '/logos/kaon.png';

test('both Kaon milestones reference the same uncropped official wordmark', () => {
  const rows = readJson('milestones.json').filter(row => row.slug === 'kaon');
  assert.equal(rows.length, 2);
  assert.deepEqual(rows.map(row => row.logo), [wordmark, wordmark]);
  const read = group => readFileSync(new URL(`../${group}${wordmark}`, import.meta.url));
  const png = read('data');
  assert.deepEqual(read('public'), png);
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.equal(png.readUInt32BE(16), png.readUInt32BE(20));
});

test('Kaon shows the unknown 2026 portion in plain language and adds zero to the year', () => {
  const row = readJson('milestones.json').find(record => record.sourceUrl === source);
  assert.equal(capitalExclusionLabel(row, 'financing totals'), 'How much was raised in 2026 is unclear. This amount isn’t included in the annual total.');
  assert.equal(countedCapital(row), 0);
  assert.throws(() => countedCapital({ ...row, note: '' }), /Invalid capital treatment/);
});

test('the existing Echo Funding Index record shows Kaon’s new name, wordmark and reported total separately from the old round', () => {
  const index = readJson('funding-index.json');
  const company = index.companies.find(record => record.slug === 'echo-neurotech');
  assert.equal(company.name, 'Kaon (formerly Echo)');
  assert.equal(company.website, 'https://kaon.bio/');
  assert.equal(company.logo, wordmark);
  const total = index.reportedTotals.find(record => record.companySlug === company.slug);
  assert.equal(total.amountUsdM, 265);
  assert.equal(total.reportedOn, '2026-12-09');
  assert.equal(total.sourceUrl, source);
  const financing = index.rounds.filter(record => record.companySlug === company.slug);
  assert.equal(financing.length, 1);
  assert.equal(financing[0].announcedOn, '2025-01-30');
  assert.equal(financing[0].displayAmount, '~$50m');
  assert.equal(countedCapital(financing[0]), 50);
});

test('Kaon’s launch appears once in the BCI capital lane as a dated total-to-date disclosure', () => {
  const milestones = readJson('milestones.json');
  const kaon = milestones.filter((row) => row.sourceUrl === source);
  assert.equal(kaon.length, 1, 'One Kaon launch milestone must be generated');
  assert.deepEqual(kaon[0], {
    company: 'Kaon', slug: 'kaon', activity: '$265m raised to date', stage: 'capital', amountUsdM: 265,
    capitalTreatment: 'cumulative-disclosure', date: '2026-12-09', datePrecision: 'day', dateBasis: 'announcement',
    note: 'Kaon, formerly Echo Neurotechnologies, emerged from stealth with a speech-restoration interface in development. The company named Andreessen Horowitz (a16z) and UC Investments as lead investors. Individual round sizes and closing dates are undisclosed.',
    sourceUrl: source, logo: wordmark, scope: 'bci',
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

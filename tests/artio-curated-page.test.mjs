import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { feedFilesPage, pageFetcher } from './helpers/feed-page-fixture.mjs';
import committedFunding from '../src/data/funding-index.json' with { type: 'json' };
import committedMilestones from '../src/data/milestones.json' with { type: 'json' };
import { CURATED_CACHE_KEYS, getCuratedFunding, getCuratedMilestones, releaseOrCommitted } from '../src/lib/curated-data-server.ts';
import { CURATED_PATHS, countRows, fetchCuratedRelease, parseFunding, parseMilestones } from '../src/lib/curated-data-reader.ts';

const sha = text => createHash('sha256').update(text).digest('hex');
const fileText = name => readFileSync(new URL(`../src/data/${name}`, import.meta.url), 'utf8');
const BASE = { milestones: sha(fileText('milestones.json')), funding: sha(fileText('funding-index.json')) };
const withRow = () => [...structuredClone(committedMilestones), { ...structuredClone(committedMilestones[0]), slug: 'new-co', company: 'New Co' }];
const withRound = () => { const next = structuredClone(committedFunding); next.rounds.push({ ...structuredClone(next.rounds[0]), stage: 'Extra' }); return next; };

function manifest(kind, dataText, base, overrides = {}) {
  const value = JSON.parse(dataText);
  return JSON.stringify({
    schema: 1, feed: kind, builtAt: '2026-12-01T10:00:00Z',
    base: { repo: 'protocol/neuro-atlas', sha: 'a'.repeat(40), commitDate: '2026-11-30T00:00:00Z', fileSha256: base, canonicalSha256: 'b'.repeat(64) },
    generator: { sha256: 'c'.repeat(64) }, output: { fileSha256: sha(dataText), rows: (() => { try { return countRows(kind, value); } catch { return 0; } })() },
    patch: { id: 'p', applied: 1, acceptedHash: 'h', accepted: [] }, tests: { gate: 'pass', failed: 0, passed: 3 }, ...overrides,
  }, null, 2) + '\n';
}

function page(kind, value, base, overrides, buildOverrides) {
  const data = JSON.stringify(value, null, 2) + '\n';
  const build = manifest(kind, data, base, buildOverrides);
  return feedFilesPage({ data, build }, CURATED_PATHS[kind], { feed: kind, schemaVersion: 1, cycle: 'a'.repeat(40), ...overrides });
}

const milestonesPage = (value, ...rest) => page('milestones', value, BASE.milestones, ...rest);
const fundingPage = (value, ...rest) => page('funding', value, BASE.funding, ...rest);
const silenced = async run => {
  const warn = console.warn;
  const lines = [];
  console.warn = line => lines.push(line);
  try { return [await run(), lines]; } finally { console.warn = warn; }
};

test('the committed files pass the row schemas', () => {
  parseMilestones(JSON.stringify(committedMilestones));
  parseFunding(JSON.stringify(committedFunding));
  assert.equal(countRows('funding', committedFunding), 452);
});

test('a page built on the committed file replaces it', async () => {
  const next = withRow();
  const release = await fetchCuratedRelease('milestones', committedMilestones, BASE.milestones, pageFetcher(milestonesPage(next)));
  assert.equal(release.origin, 'page');
  assert.deepEqual(release.value, next);
  assert.equal(release.base, BASE.milestones);
  assert.match(release.revision, /^[a-f0-9]{40}$/);
  const funds = await fetchCuratedRelease('funding', committedFunding, BASE.funding, pageFetcher(fundingPage(withRound())));
  assert.equal(funds.origin, 'page');
  assert.equal(funds.value.rounds.length, committedFunding.rounds.length + 1);
});

test('a page built on another committed file is a valid answer that gives the committed data', async () => {
  const [release, lines] = await silenced(() => fetchCuratedRelease('milestones', committedMilestones, BASE.milestones, pageFetcher(page('milestones', withRow(), 'f'.repeat(64)))));
  assert.equal(release.origin, 'committed');
  assert.equal(release.value, committedMilestones);
  assert.equal(lines.length, 1);
});

test('a page that fails any check is rejected with one warning and no body', async () => {
  const row = committedMilestones[0];
  const cases = {
    fewerRows: milestonesPage(committedMilestones.slice(1)),
    missingField: milestonesPage([...committedMilestones, { company: 'x' }]),
    wrongType: milestonesPage([...committedMilestones, { ...row, amountUsdM: 'ten' }]),
    badHash: milestonesPage(withRow(), undefined, { output: { fileSha256: 'd'.repeat(64), rows: 127 } }),
    wrongFeed: milestonesPage(withRow(), undefined, { feed: 'funding' }),
    wrongMetaFeed: milestonesPage(withRow(), { feed: 'funding' }),
    gateHeld: milestonesPage(withRow(), undefined, { tests: { gate: 'hold', failed: 0 } }),
    gateAnyText: milestonesPage(withRow(), undefined, { tests: { gate: 'ok', failed: 0 } }),
    failedTests: milestonesPage(withRow(), undefined, { tests: { gate: 'pass', failed: 2 } }),
    rowCountLies: milestonesPage(withRow(), undefined, { output: { fileSha256: sha(JSON.stringify(withRow(), null, 2) + '\n'), rows: 5 } }),
  };
  for (const [name, html] of Object.entries(cases)) {
    const [outcome, lines] = await silenced(() => fetchCuratedRelease('milestones', committedMilestones, BASE.milestones, pageFetcher(html)).then(() => 'resolved', () => 'rejected'));
    assert.equal(outcome, 'rejected', name);
    assert.equal(lines.length, 1, name);
    assert.match(lines[0], /^Artio page neuro-atlas-milestones-data rejected: /, name);
  }
});

test('a missing key or a wrong type in a funding list is rejected', async () => {
  const committed = committedFunding;
  const noRounds = withRound();
  delete noRounds.rounds;
  const badRound = withRound();
  badRound.rounds[0].amountUsdM = '5';
  const badMarker = withRound();
  badMarker.milestones[0].marker = 'XYZ';
  const fewer = structuredClone(committed);
  fewer.investors.pop();
  for (const value of [noRounds, badRound, badMarker, fewer]) {
    const [outcome] = await silenced(() => fetchCuratedRelease('funding', committed, BASE.funding, pageFetcher(page('funding', value, BASE.funding))).then(() => 'resolved', () => 'rejected'));
    assert.equal(outcome, 'rejected');
  }
  assert.throws(() => parseFunding('[]'));
  assert.throws(() => parseMilestones('[]'));
});

test('an unreachable page throws, so a cache keeps its earlier entry', async () => {
  const [outcome] = await silenced(() => fetchCuratedRelease('milestones', committedMilestones, BASE.milestones, async () => { throw new Error('down'); }).then(() => 'resolved', () => 'rejected'));
  assert.equal(outcome, 'rejected');
});

test('the cache keys carry the hash of the committed file', () => {
  assert.ok(CURATED_CACHE_KEYS.milestones.includes(BASE.milestones));
  assert.ok(CURATED_CACHE_KEYS.funding.includes(BASE.funding));
});

test('a cached release is used only when it was built on the committed file', async () => {
  const base = BASE.milestones;
  const next = withRow();
  const release = base => async () => ({ value: next, origin: 'page', revision: 'r', base });
  assert.equal(await releaseOrCommitted(release(base), committedMilestones, base), next);
  assert.equal(await releaseOrCommitted(release('e'.repeat(64)), committedMilestones, base), committedMilestones);
  assert.equal(await releaseOrCommitted(async () => { throw new Error('down'); }, committedMilestones, base), committedMilestones);
});

test('outside the Next runtime the server readers return the committed files', async () => {
  assert.deepEqual(await getCuratedMilestones(), committedMilestones);
  assert.deepEqual(await getCuratedFunding(), committedFunding);
});

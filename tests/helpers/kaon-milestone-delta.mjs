import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sha256, validateReviewedFilesFixture } from '../../scripts/qa/build-reviewed-delta.mjs';

export function validateKaonMilestoneDelta(text) {
  assert.equal(sha256(text), '5dc1bc844e1149a4673eb311da0c8931e056493f47c716ed837330251b94b8a2', 'Immutable reviewed Kaon launch and Echo identity');
  const delta = validateReviewedFilesFixture(JSON.parse(text));
  assert.equal(delta.baselineSha, 'dadb472b5019548bfaf20d889f89a938a5f56a4e');
  assert.deepEqual(delta.files.map(entry => entry.path), [
    'data/market-memo-q1-2026/milestones.csv', 'src/data/milestones.json', 'src/data/methodology-sources.json',
  ]);
  for (const entry of delta.files) {
    assert.equal(entry.delta.changes.length, 1);
    const [change] = entry.delta.changes;
    assert.deepEqual(change.path, entry.path === 'src/data/methodology-sources.json' ? ['disclosures'] : []);
    assert.deepEqual(change.edits.map(({ before, after }) => [before.length, after.length]),
      change.path.length ? [[0, 1]] : [[1, 1], [0, 1]]);
  }
  return delta;
}
export const KAON_MILESTONE_DELTA = validateKaonMilestoneDelta(readFileSync(new URL('../fixtures/kaon-milestone-delta-20261209.json', import.meta.url), 'utf8'));
export const kaonEntry = file => KAON_MILESTONE_DELTA.files.find(entry => entry.path === file);
export const KAON_SOURCE = kaonEntry('src/data/milestones.json').delta.changes[0].edits.at(-1).after[0].sourceUrl;
export const ECHO_SOURCE = kaonEntry('src/data/milestones.json').delta.changes[0].edits[0].before[0].sourceUrl;
export const kaonSources = file => file === 'src/data/methodology-sources.json' ? [KAON_SOURCE] : [KAON_SOURCE, ECHO_SOURCE];

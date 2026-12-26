import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { sha256 } from '../scripts/qa/build-reviewed-delta.mjs';
import { applyReviewedDelta } from '../scripts/qa/reviewed-delta.mjs';
import {
  CONTINUOUS_MILESTONES_DELTA,
  currentContinuousMilestonesHash,
  restoreBeforeContinuousMilestonesFile,
} from './helpers/continuous-milestones-revision.mjs';

test('the Milestones presentation edge preserves both exact checkpoints and rejects unreviewed bytes', () => {
  for (const entry of CONTINUOUS_MILESTONES_DELTA.files) {
    const live = readFileSync(new URL('../' + entry.path, import.meta.url), 'utf8');
    const before = restoreBeforeContinuousMilestonesFile(live, entry.path);
    assert.equal(sha256(before), entry.beforeSha256);
    assert.equal(sha256(live), currentContinuousMilestonesHash(entry.path, sha256(before)));
    assert.equal(applyReviewedDelta(before.split('\n'), entry.delta).join('\n'), live);
    assert.throws(() => restoreBeforeContinuousMilestonesFile(before, entry.path), assert.AssertionError);
    assert.throws(() => restoreBeforeContinuousMilestonesFile(live.replace('import ', 'import  '), entry.path), assert.AssertionError);
    assert.equal(currentContinuousMilestonesHash(entry.path, 'not the pinned parent'), 'not the pinned parent');
  }
  assert.equal(restoreBeforeContinuousMilestonesFile('unchanged data', 'src/data/milestones.json'), 'unchanged data');
});

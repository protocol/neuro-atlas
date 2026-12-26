import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { restoreReviewedFile, sha256, validateReviewedFilesFixture } from '../../scripts/qa/build-reviewed-delta.mjs';

// This edge is presentation-only. Keep the earlier source, finance, and CorTec
// checkpoints frozen; only the exact renderers on this branch extend them.
const fixture = readFileSync(new URL('../fixtures/milestones-continuous-runtime-delta.json', import.meta.url), 'utf8');
assert.equal(sha256(fixture), '58d24735affd919edcca59ed2819a2b5467d391d698b2fb517d8a8d922aefeb1');
export const CONTINUOUS_MILESTONES_DELTA = validateReviewedFilesFixture(JSON.parse(fixture));
assert.equal(CONTINUOUS_MILESTONES_DELTA.baselineSha, '29aa4645352dcb95ef52d796981b6e7e275ac3f0');
assert.deepEqual(CONTINUOUS_MILESTONES_DELTA.files.map(({ path }) => path), [
  'src/app/milestones/page.tsx',
  'src/components/milestone-timeline.tsx',
  'src/components/sections/milestones-section.tsx',
]);

export function currentContinuousMilestonesHash(file, parentHash) {
  const entry = CONTINUOUS_MILESTONES_DELTA.files.find(entry => entry.path === file);
  return entry?.beforeSha256 === parentHash ? entry.afterSha256 : parentHash;
}

export function restoreBeforeContinuousMilestonesFile(text, file) {
  const entry = CONTINUOUS_MILESTONES_DELTA.files.find(entry => entry.path === file);
  if (!entry) return text;
  assert.equal(sha256(text), entry.afterSha256, file + ': exact continuous Milestones bytes');
  const restored = restoreReviewedFile(text, CONTINUOUS_MILESTONES_DELTA, file);
  assert.equal(sha256(restored), entry.beforeSha256, file + ': exact predecessor bytes');
  return restored;
}

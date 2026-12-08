import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sha256, validateReviewedFilesFixture } from '../../scripts/qa/build-reviewed-delta.mjs';

const text = readFileSync(new URL('../fixtures/milestones-cleanup-delta-20261208.json', import.meta.url), 'utf8');
assert.equal(sha256(text), 'd3b65664898ab9f814033f4faa4afdc2d462030388a32a819568681f7188001f', 'Pin the exact UI-only change independently of fixture generation');
export const MILESTONES_CLEANUP_DELTA = validateReviewedFilesFixture(JSON.parse(text));
assert.deepEqual(MILESTONES_CLEANUP_DELTA.files.map(file => file.path), [
  'src/components/milestone-timeline.tsx',
  'src/components/sections/milestones-section.tsx',
]);

export function currentMilestonesCleanupHash(path, previousHash) {
  const entry = MILESTONES_CLEANUP_DELTA.files.find(file => file.path === path);
  return entry && entry.beforeSha256 === previousHash ? entry.afterSha256 : previousHash;
}
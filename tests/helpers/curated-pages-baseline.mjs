import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { restoreReviewedFile, sha256, validateReviewedFilesFixture } from '../../scripts/qa/build-reviewed-delta.mjs';

const deltaText = readFileSync(new URL('../fixtures/curated-pages-file-delta.json', import.meta.url), 'utf8');
assert.equal(sha256(deltaText), '44d54692a28c2aee4edc9ca1b2a218859b90067f914249f3e0b269028d93ff44', 'Exact curated-data page edge, not a regenerated allowance');
export const CURATED_PAGES_DELTA = validateReviewedFilesFixture(JSON.parse(deltaText));
assert.equal(CURATED_PAGES_DELTA.baselineSha, '16e02912d0c8e44c6a12e1ac51d24664febc0b69');
assert.deepEqual(CURATED_PAGES_DELTA.files.map(file => file.path), [
  'src/app/funding/page.tsx', 'src/app/milestones/page.tsx', 'src/components/milestone-timeline.tsx',
]);

export const restoreBeforeCuratedPagesFile = (text, file) => restoreReviewedFile(text, CURATED_PAGES_DELTA, file);

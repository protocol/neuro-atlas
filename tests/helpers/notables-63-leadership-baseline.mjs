import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { restoreReviewedFile, sha256, validateReviewedFilesFixture } from '../../scripts/qa/build-reviewed-delta.mjs';

const fixture = readFileSync(new URL('../fixtures/notables-63-leadership-correction.json', import.meta.url), 'utf8');
assert.equal(sha256(fixture), 'fb84d0b2bfb412748ac6917ab0b201237322f51a9bf8011f19793252c33c8083', 'Immutable single-marker correction');
export const LEADERSHIP_CORRECTION = validateReviewedFilesFixture(JSON.parse(fixture));

const formerSource = 'https://science.xyz/news/leadership-shahida/';
const laterSource = 'https://neuralink.com/updates/neuralink-receives-fda-approval-to-launch-link-pivotal-study/';

// Only historical test readers reconstruct the single removed row. Earlier
// checkpoints either still contain the row or predate the later LINK marker.
// The exact delta engine keeps unrelated edited records visible to old goldens.
export function beforeLeadershipCorrection(text, file) {
  if (!LEADERSHIP_CORRECTION.files.some(entry => entry.path === file) || text.includes(formerSource) || !text.includes(laterSource)) return text;
  return restoreReviewedFile(text, LEADERSHIP_CORRECTION, file);
}

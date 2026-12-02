import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { restoreReviewedFile, sha256, validateReviewedFilesFixture } from '../../scripts/qa/build-reviewed-delta.mjs';

// One additive inverse for the isolated readout cleanup; original scientific and
// historical byte fixtures remain unchanged. Runtime source never imports this.
const text = readFileSync(new URL('../fixtures/chart-readout-cleanup-file-delta.json', import.meta.url), 'utf8');
assert.equal(sha256(text), '30b8db5ce9dde2c3782453d1ab67e810532a6ba339d548a10cc932c129324918');
export const READOUT_CLEANUP_DELTA = validateReviewedFilesFixture(JSON.parse(text));
assert.equal(READOUT_CLEANUP_DELTA.baselineSha, '9d9dce70b120ea89c2fd11dce2182b3032ec3cac');
assert.deepEqual(READOUT_CLEANUP_DELTA.files.map(file => file.path), ['src/components/draft-chart-plot.tsx', 'src/components/draft-chart-plot.css', 'src/components/pace-readings.tsx', 'src/components/chart-modal-slots.tsx']);
for (const file of READOUT_CLEANUP_DELTA.files) assert.equal(file.encoding, 'lines');
export const restoreBeforeReadoutCleanup = (text, file) => restoreReviewedFile(text, READOUT_CLEANUP_DELTA, file);

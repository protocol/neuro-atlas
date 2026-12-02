import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { restoreReviewedFile, sha256, validateReviewedFilesFixture } from '../../scripts/qa/build-reviewed-delta.mjs';

// One additive inverse for the isolated readout cleanup; original scientific and
// historical byte fixtures remain unchanged. Runtime source never imports this.
const text = readFileSync(new URL('../fixtures/chart-readout-cleanup-file-delta.json', import.meta.url), 'utf8');
assert.equal(sha256(text), '61d7c4b90bd7402e091b2992cf81761ce1633bcbcc474655cb46770fde552a33');
export const READOUT_CLEANUP_DELTA = validateReviewedFilesFixture(JSON.parse(text));
assert.equal(READOUT_CLEANUP_DELTA.baselineSha, '4a0e7128b2a5bc9ec1316a02f2006e53fbc94919');
assert.deepEqual(READOUT_CLEANUP_DELTA.files.map(file => file.path), ['src/components/draft-chart-plot.tsx', 'src/components/draft-chart-plot.css', 'src/components/pace-readings.tsx']);
for (const file of READOUT_CLEANUP_DELTA.files) assert.equal(file.encoding, 'lines');
export const restoreBeforeReadoutCleanup = (text, file) => restoreReviewedFile(text, READOUT_CLEANUP_DELTA, file);

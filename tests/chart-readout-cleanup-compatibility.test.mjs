import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { sha256 } from '../scripts/qa/build-reviewed-delta.mjs';

test('readout cleanup reverses only its four exact UI-file deltas without changing historical fixtures', async () => {
  assert.ok(existsSync('tests/helpers/chart-readout-cleanup-baseline.mjs'), 'Provide the bounded UI-only inverse for historical byte checks');
  const { READOUT_CLEANUP_DELTA, restoreBeforeReadoutCleanup } = await import('./helpers/chart-readout-cleanup-baseline.mjs');
  assert.equal(READOUT_CLEANUP_DELTA.baselineSha, '9d9dce70b120ea89c2fd11dce2182b3032ec3cac');
  assert.deepEqual(READOUT_CLEANUP_DELTA.files.map(file => file.path), ['src/components/draft-chart-plot.tsx', 'src/components/draft-chart-plot.css', 'src/components/pace-readings.tsx', 'src/components/chart-modal-slots.tsx']);
  for (const file of READOUT_CLEANUP_DELTA.files) {
    const text = readFileSync(file.path, 'utf8');
    assert.equal(sha256(text), file.afterSha256, file.path + ': exact isolated UI endpoint');
    assert.equal(sha256(restoreBeforeReadoutCleanup(text, file.path)), file.beforeSha256, file.path + ': original bytes');
    assert.throws(() => restoreBeforeReadoutCleanup('// unreviewed extra line\n' + text, file.path));
    const unlistedEdit = text.replace(/^([^\n]*)/, '$1 /* UNREVIEWED */');
    assert.notEqual(sha256(restoreBeforeReadoutCleanup(unlistedEdit, file.path)), file.beforeSha256, 'Untouched-line changes survive to the original historical golden');
  }
  assert.equal(restoreBeforeReadoutCleanup('untouched', 'src/data/draft-chart-evidence.json'), 'untouched');
});

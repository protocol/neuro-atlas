import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { restoreReviewedFile, sha256, validateReviewedFilesFixture } from '../../scripts/qa/build-reviewed-delta.mjs';
import { restoreReviewedDelta } from '../../scripts/qa/reviewed-delta.mjs';
import { parseCsv } from '../../scripts/lib/funding-index.mjs';
import { rewindAnnualReviewFile, rewindAnnualReviewRows } from './annual-funding-review-delta.mjs';

const text = readFileSync(new URL('../fixtures/neuromodulation-acquisition-delta.json', import.meta.url), 'utf8');
assert.equal(sha256(text), '3a3e7f96be23ec19534fe06c16ec8fb30c4e122fb189c71bd1a577db6b0ba2b7', 'Immutable milestone acquisition delta');
export const ACQUISITION_DELTA = validateReviewedFilesFixture(JSON.parse(text));
const findEntry = file => ACQUISITION_DELTA.files.find(entry => entry.path === file);
const current = raw => /Noctrix Health|SPR Therapeutics|rmd-20260630\.htm#f-1457-1|mdt-20261030\.htm/.test(raw);

// Test-only inverse. Older endpoints pass through untouched; untouched
// mutations on current data must still reach the older regression assertions.
export function rewindAcquisitionFile(raw, file, strict = false) {
  raw = rewindAnnualReviewFile(raw, file, strict);
  const entry = findEntry(file);
  if (!entry || !current(raw.toString())) return raw;
  const text = raw.toString();
  if (strict) assert.equal(sha256(text), entry.afterSha256, `${file}: exact acquisition endpoint`);
  if (entry.encoding === 'json') {
    const { space, finalNewline } = entry.afterFormat;
    assert.equal(JSON.stringify(JSON.parse(text), null, space) + (finalNewline ? '\n' : '') === text, true, `${file}: canonical JSON`);
  }
  const prior = restoreReviewedFile(text, ACQUISITION_DELTA, file);
  if (strict) assert.equal(sha256(prior), entry.beforeSha256, `${file}: exact pre-acquisition endpoint`);
  return prior;
}

export function rewindAcquisitionRows(value, file) {
  value = rewindAnnualReviewRows(value, file);
  const entry = findEntry(file);
  if (!entry || !current(JSON.stringify(value))) return value;
  if (entry.encoding === 'json') return restoreReviewedDelta(value, entry.delta);
  const result = structuredClone(value);
  const [change] = entry.delta.changes;
  const header = 'company,nf_slug,activity,stage,amount_usd_m,date,date_precision,note,source_url,scope,date_basis,capital_treatment';
  const decode = line => parseCsv(header + '\n' + line)[0];
  assert.equal(result.length, change.afterLength - 2, `${file}: exact row count`);
  for (const edit of [...change.edits].reverse()) {
    const index = edit.afterIndex - 1;
    assert.deepEqual(result.slice(index, index + edit.after.length), edit.after.map(decode), `${file}: exact acquisition rows`);
    result.splice(index, edit.after.length, ...edit.before.map(decode));
  }
  return result;
}

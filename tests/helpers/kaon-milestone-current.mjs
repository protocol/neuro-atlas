import assert from 'node:assert/strict';
import { restoreReviewedFile, sha256 } from '../../scripts/qa/build-reviewed-delta.mjs';
import { parseCsv } from '../../scripts/lib/funding-index.mjs';
import { KAON_MILESTONE_DELTA, kaonEntry, kaonSources } from './kaon-milestone-delta.mjs';
import { rewindKaonPresentation, rewindKaonMilestoneRows } from './kaon-presentation-delta.mjs';

const CSV_HEADER = 'company,nf_slug,activity,stage,amount_usd_m,date,date_precision,note,source_url,scope,date_basis,capital_treatment';

// Bind actual current raw bytes independently, then hand the prior bytes to
// an existing lock unchanged. This cannot approve a caller-supplied hash or
// reconcile any other difference from that lock's older checkpoint.
export function projectCurrentKaonFile(raw, file) {
  raw = rewindKaonPresentation(raw, file, true);
  const entry = kaonEntry(file);
  if (!entry) return raw;
  assert.equal(sha256(raw), entry.afterSha256, file + ': exact raw Kaon endpoint');
  const before = restoreReviewedFile(raw.toString(), KAON_MILESTONE_DELTA, file);
  assert.equal(sha256(before), entry.beforeSha256, file + ': exact pre-Kaon endpoint');
  return before;
}

// Parsed conservation projection for current-data checks. No legacy reader
// is imported; only the pinned launch and historical display identity rewind.
export function projectCurrentKaonRows(value, file) {
  value = rewindKaonMilestoneRows(value, file);
  const entry = kaonEntry(file);
  if (!entry) return value;
  const [change] = entry.delta.changes;

  const csv = entry.encoding === 'lines';
  const catalog = change.path.length > 0;
  const result = structuredClone(value);
  const rows = catalog ? result.disclosures : result;
  assert.ok(Array.isArray(rows), file + ': exact reviewed row array');
  assert.equal(rows.length, change.afterLength - (csv ? 2 : 0), file + ': exact Kaon row count');
  const sourceOf = row => catalog ? row?.[0] : csv ? row?.source_url : row?.sourceUrl;
  for (const source of kaonSources(file)) assert.equal(rows.filter(row => sourceOf(row) === source).length, 1, file + ': each reviewed source occurs once');
  const parse = row => csv ? parseCsv(CSV_HEADER + '\n' + row)[0] : row;
  for (const edit of [...change.edits].reverse()) {
    const index = edit.afterIndex - (csv ? 1 : 0);
    assert.deepEqual(rows.slice(index, index + edit.after.length), edit.after.map(parse), file + ': exact complete Kaon change at reviewed position');
    rows.splice(index, edit.after.length, ...edit.before.map(row => structuredClone(parse(row))));
  }
  return result;
}

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sha256, validateReviewedFilesFixture } from '../../scripts/qa/build-reviewed-delta.mjs';
import { parseCsv } from '../../scripts/lib/funding-index.mjs';

// Current-only acceptance: never import a historical reader here. The original
// 53-path lock and its historical fixtures remain byte-identical. Data is from
// ed875374ade5d58723a7a0f50376209af4fa6ea5; the historical-year shelf is from
// 5f7fae369b717d64bdf9ee9c7245c049cf0a35ee plus the plain-language copy in
// 2775c61. Generation is not approval.
const deltaText = readFileSync(new URL('../fixtures/cortec-grant-date-delta-20261130.json', import.meta.url), 'utf8');
export function validateCorTecDateDelta(text) {
  assert.equal(sha256(text), '71956537158ed57250ffd8a7dc63f7c3db11d99e8214bb477aebbc819cc9f256', 'Exact reviewed CorTec signing-date correction, not a regenerated allowance');
  const delta = validateReviewedFilesFixture(JSON.parse(text));
  assert.equal(delta.baselineSha, 'f0dd502e2145fc15a38ce68d8d9727085c3de898');
  assert.deepEqual(delta.files.map(file => file.path), [
    'data/market-memo-q1-2026/milestones.csv',
    'src/data/milestones.json',
    'src/data/methodology-sources.json',
    'src/components/milestone-timeline.tsx',
  ]);
  return delta;
}
export const CORTEC_DATE_DELTA = validateCorTecDateDelta(deltaText);

export function currentCorTecDateFileHash(file, originalHash) {
  const entry = CORTEC_DATE_DELTA.files.find(entry => entry.path === file);
  return entry?.beforeSha256 === originalHash ? entry.afterSha256 : originalHash;
}

const SOURCE = 'https://cordis.europa.eu/project/id/190118958';
const CSV_HEADER = 'company,nf_slug,activity,stage,amount_usd_m,date,date_precision,note,source_url,scope,date_basis,capital_treatment';

/**
 * Current-only conservation projection, after the independent raw hash check.
 * Require the entire exact current row/label at its original position, once;
 * only its pinned predecessor participates in immutable parent comparisons.
 * All other records, fields, presence and order survive unchanged.
 */
export function projectCurrentCorTecDate(value, file) {
  const entry = CORTEC_DATE_DELTA.files.find(entry => entry.path === file);
  if (!entry || !['src/data/milestones.json', 'src/data/methodology-sources.json', 'data/market-memo-q1-2026/milestones.csv'].includes(file)) return value;
  const result = structuredClone(value);
  const csv = entry.encoding === 'lines';
  const catalog = file === 'src/data/methodology-sources.json';
  const edit = entry.delta.changes[0].edits[0];
  const index = edit.afterIndex - (csv ? 1 : 0);
  const rows = catalog ? result.disclosures : result;
  const sourceOf = row => catalog ? row?.[0] : csv ? row?.source_url : row?.sourceUrl;
  assert.ok(Array.isArray(rows), file + ': exact reviewed row array');
  assert.equal(rows.filter(row => sourceOf(row) === SOURCE).length, 1, file + ': CorTec source occurs once');
  const record = row => csv ? parseCsv(CSV_HEADER + '\n' + row)[0] : row;
  const expected = edit.after.map(record);
  assert.deepEqual(rows.slice(index, index + expected.length), expected, file + ': entire exact current CorTec row/label and structured-source entry at the reviewed position');
  rows.splice(index, expected.length, ...edit.before.map(row => structuredClone(record(row))));
  return result;
}

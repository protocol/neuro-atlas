import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { restoreReviewedFile, sha256, validateReviewedFilesFixture } from '../../scripts/qa/build-reviewed-delta.mjs';
import { restoreReviewedDelta } from '../../scripts/qa/reviewed-delta.mjs';
import { parseCsv } from '../../scripts/lib/funding-index.mjs';

const fixtureText = readFileSync(new URL('../fixtures/notables-68-delta.json', import.meta.url), 'utf8');
assert.equal(sha256(fixtureText), '1419f44caae41998357e2ba5c1a8b560fdf830b7d3f589c347f8776619c477a8', 'Immutable Notables 68 six-record and citation delta');
export const NOTABLES_68_DELTA = validateReviewedFilesFixture(JSON.parse(fixtureText));
const entryFor = file => NOTABLES_68_DELTA.files.find(entry => entry.path === file);
const current = text => /robotic-arm-embodiment\/|texas-semiconductor-innovation-fund-grant-to-neuralink|quanqiushoukuannaohukejisanquanyanyunaojijiekouzhengshiqidonggcpzhucelinchuang/.test(text);
const header = 'company,nf_slug,activity,stage,amount_usd_m,date,date_precision,note,source_url,scope,date_basis,capital_treatment';

// Historical replay only: exact reviewed inverse before every earlier edge.
// Raw application data/render tests never import this helper. Prior hashes stay fixed.
export function beforeNotables68File(raw, file) {
  const entry = entryFor(file);
  if (!entry || !current(raw.toString())) return raw;
  return restoreReviewedFile(raw.toString(), NOTABLES_68_DELTA, file);
}
export function beforeNotables68Rows(value, file) {
  const entry = entryFor(file);
  if (!entry || !current(JSON.stringify(value))) return value;
  if (entry.encoding === 'json') return restoreReviewedDelta(value, entry.delta);
  assert.equal(file, 'data/market-memo-q1-2026/milestones.csv');
  const [change] = entry.delta.changes;
  const result = structuredClone(value);
  assert.equal(result.length, change.afterLength - 2, 'Exact #68 CSV row count');
  const decode = line => parseCsv(header + '\n' + line)[0];
  for (const edit of [...change.edits].reverse()) {
    const index = edit.afterIndex - 1;
    assert.deepEqual(result.slice(index, index + edit.after.length), edit.after.map(decode), 'Exact #68 canonical additions');
    result.splice(index, edit.after.length, ...edit.before.map(decode));
  }
  return result;
}

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { restoreReviewedFile, sha256, validateReviewedFilesFixture } from '../../scripts/qa/build-reviewed-delta.mjs';
import { restoreReviewedDelta } from '../../scripts/qa/reviewed-delta.mjs';
import { parseCsv } from '../../scripts/lib/funding-index.mjs';
import { rewindNeoFile, rewindNeoRows } from './neuracle-neo-delta.mjs';

const fixture = readFileSync(new URL('../fixtures/kaon-presentation-delta-20261210.json', import.meta.url), 'utf8');
assert.equal(sha256(fixture), '109e5b7a2560a948062aa65f7dc07d72509fdf9de1bef0080f192962041c9e50');
export const KAON_PRESENTATION_DELTA = validateReviewedFilesFixture(JSON.parse(fixture));
const milestoneCsv = 'data/market-memo-q1-2026/milestones.csv';
const milestoneJson = 'src/data/milestones.json';
const entryFor = file => KAON_PRESENTATION_DELTA.files.find(entry => entry.path === file);
const newTokens = ['cumulative-disclosure', 'Kaon (formerly Echo)', '/logos/kaon.png', 'How much was raised in 2026 is unclear.', 'https://kaon.bio/'];
const hasPresentation = text => newTokens.some(token => text.includes(token));

// Historic probes may pass an older file. Do not rewrite such files. Where the
// new edge is present, restore only the pinned edits, leaving other mutations
// visible to the pre-existing historical checks. Current locks also bind bytes.
export function rewindKaonPresentation(raw, file, strict = false) {
  raw = rewindNeoFile(raw, file, strict);
  const entry = entryFor(file);
  if (!entry || !hasPresentation(raw.toString())) return raw;
  const text = raw.toString();
  if (strict) assert.equal(sha256(text), entry.afterSha256, file + ': exact Kaon presentation endpoint');
  if (entry.encoding === 'json') {
    const { space, finalNewline } = entry.afterFormat;
    const encoded = JSON.stringify(JSON.parse(text), null, space) + (finalNewline ? '\n' : '');
    assert.equal(encoded === text, true, file + ': refuse unreviewed JSON formatting');
  }
  const prior = restoreReviewedFile(text, KAON_PRESENTATION_DELTA, file);
  if (strict) assert.equal(sha256(prior), entry.beforeSha256, file + ': exact old endpoint');
  return prior;
}

export function rewindKaonMilestoneRows(value, file) {
  value = rewindNeoRows(value, file);
  if ((file !== milestoneCsv && file !== milestoneJson) || !hasPresentation(JSON.stringify(value))) return value;
  const entry = entryFor(file);
  if (file === milestoneJson) return restoreReviewedDelta(value, entry.delta);
  const result = structuredClone(value);
  const change = entry.delta.changes[0];
  const header = 'company,nf_slug,activity,stage,amount_usd_m,date,date_precision,note,source_url,scope,date_basis,capital_treatment';
  assert.equal(result.length, change.afterLength - 2, file + ': exact row count');
  for (const edit of [...change.edits].reverse()) {
    const i = edit.afterIndex - 1;
    const decode = line => parseCsv(header + '\n' + line)[0];
    assert.deepEqual(result.slice(i, i + edit.after.length), edit.after.map(decode), file + ': exact presentation rows');
    result.splice(i, edit.after.length, ...edit.before.map(decode));
  }
  return result;
}

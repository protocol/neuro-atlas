import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { restoreReviewedFile, sha256, validateReviewedFilesFixture } from '../../scripts/qa/build-reviewed-delta.mjs';
import { restoreReviewedDelta } from '../../scripts/qa/reviewed-delta.mjs';
import { parseCsv } from '../../scripts/lib/funding-index.mjs';
import { rewindAcquisitionFile, rewindAcquisitionRows } from './neuromodulation-acquisition-delta.mjs';

const fixtureText = readFileSync(new URL('../fixtures/neuracle-neo-delta-20261210.json', import.meta.url), 'utf8');
assert.equal(sha256(fixtureText), '99647008a31c4abae822b1c9714952d25b4840047de5bd8934c98fe3dce9faec', 'Immutable Neuracle NEO and ecosystem evidence delta');
export const NEURACLE_NEO_DELTA = validateReviewedFilesFixture(JSON.parse(fixtureText));
const entryFor = file => NEURACLE_NEO_DELTA.files.find(entry => entry.path === file);
const currentTokens = ['国械注准20263120537', 'prospectus lists first approval on March 13, 2026', 'c237a149847/page.htm', 'doc-inkchcza3498532.shtml', 'cartersciences.com/neurotech-globe', 'Carter Sciences’ Neurotech Globe', '@/components/supporting-record-source'];
const hasNeoDelta = text => currentTokens.some(token => text.includes(token));

// Historical source-directory checks remove the exact NeuroAI addition first.
export function rewindNeuroAiCatalog(raw, file) {
  if (file === 'src/data/methodology-sources.json' && /paper\.cneuromod\.ca\/data-availability|\/facebookresearch\/(?:brain-perception-decoder|universal-brain)\/|\/facebook\/universal-brain-base|2130973845553090665/.test(raw.toString())) {
    const text = raw.toString();
    const catalog = JSON.parse(text);
    assert.equal(JSON.stringify(catalog, null, 2) + '\n', text, 'Canonical NeuroAI catalog format');
    const prefixes = [['datasets', 1], ['studies', 4], ['disclosures', 2], ['reference', 2]];
    const additions = prefixes.map(([key, count]) => [key, catalog[key].slice(0, count)]);
    assert.equal(sha256(JSON.stringify(additions)), '58ddf1848b8df69d54dc161fb6d6b53da011a9d5231518b7ef6532fc67743f7a', 'Exact nine reviewed NeuroAI catalog records');
    for (const [key, count] of prefixes) catalog[key].splice(0, count);
    raw = JSON.stringify(catalog, null, 2) + '\n';
  }
  return raw;
}

// Only for historical test projections. Rewind before Kaon and keep other
// mutations visible to their original assertions, or bind the exact raw endpoint.
export function rewindNeoFile(raw, file, strict = false) {
  raw = rewindAcquisitionFile(raw, file, strict);
  raw = rewindNeuroAiCatalog(raw, file);
  const entry = entryFor(file);
  if (!entry || !hasNeoDelta(raw.toString())) return raw;
  const text = raw.toString();
  if (strict) assert.equal(sha256(text), entry.afterSha256, file + ': exact Neuracle endpoint');
  if (entry.encoding === 'json') {
    const { space, finalNewline } = entry.afterFormat;
    assert.equal(JSON.stringify(JSON.parse(text), null, space) + (finalNewline ? '\n' : '') === text, true, file + ': refuse unreviewed JSON formatting');
  }
  const prior = restoreReviewedFile(text, NEURACLE_NEO_DELTA, file);
  if (strict) assert.equal(sha256(prior), entry.beforeSha256, file + ': exact pre-Neuracle endpoint');
  return prior;
}

export function rewindNeoRows(value, file) {
  value = rewindAcquisitionRows(value, file);
  const entry = entryFor(file);
  if (!entry || !hasNeoDelta(JSON.stringify(value))) return value;
  if (entry.encoding === 'json') return restoreReviewedDelta(value, entry.delta);
  if (!file.endsWith('.csv')) return value;
  const [change] = entry.delta.changes;
  const result = structuredClone(value);
  const header = file === 'data/funding-index/milestones.csv'
    ? 'company_slug,announced_on,date_precision,marker,indication,source_url,note,date_basis'
    : 'company,nf_slug,activity,stage,amount_usd_m,date,date_precision,note,source_url,scope,date_basis,capital_treatment';
  const decode = line => parseCsv(header + '\n' + line)[0];
  assert.equal(result.length, change.afterLength - 2, file + ': exact row count');
  for (const edit of [...change.edits].reverse()) {
    const index = edit.afterIndex - 1; // CSV header is not a parsed record.
    assert.deepEqual(result.slice(index, index + edit.after.length), edit.after.map(decode), file + ': exact Neuracle rows');
    result.splice(index, edit.after.length, ...edit.before.map(decode));
  }
  return result;
}

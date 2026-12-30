import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { restoreReviewedFile, sha256, validateReviewedFilesFixture } from '../../scripts/qa/build-reviewed-delta.mjs';
import { restoreReviewedDelta } from '../../scripts/qa/reviewed-delta.mjs';
import { parseCsv } from '../../scripts/lib/funding-index.mjs';
import { beforeNotables68File, beforeNotables68Rows } from './notables-68-baseline.mjs';

const fixture = readFileSync(new URL('../fixtures/annual-funding-review-20261218-delta.json', import.meta.url), 'utf8');
assert.equal(sha256(fixture), '3184433a5b54ba76f268b590f991eec8101943b0401b6ba86807f154e3041428', 'Immutable December funding-review delta');
export const ANNUAL_REVIEW_DELTA = validateReviewedFilesFixture(JSON.parse(fixture));
const findEntry = file => ANNUAL_REVIEW_DELTA.files.find(entry => entry.path === file);
const isAnnual = text => /gestala\.com\/news\/32|302781809\.html|302830611\.html|mln-connects-newsletter-december-3-2026|20261207\/|the-neurotech-funding-review-2026/.test(text);
const timelineFile = 'data/market-memo-q1-2026/milestones.csv';
const timelineHeader = 'company,nf_slug,activity,stage,amount_usd_m,date,date_precision,note,source_url,scope,date_basis,capital_treatment';

// Reverse this later, independently reviewed source addition only while
// reconstructing the frozen annual-review endpoint. Its digest checks every
// other byte, including reordering or mutations to unrelated source rows.
export function beforeMaleCnsStudy(raw) {
  const doi = 'https://doi.org/10.1016/j.cell.2026.08.015';
  if (!raw.includes(doi)) return raw;
  const catalog = JSON.parse(raw);
  assert.equal(JSON.stringify(catalog, null, 2) + '\n', raw);
  assert.equal(Object.values(catalog).flat().filter(([url]) => url === doi).length, 1);
  const index = catalog.studies.findIndex(([url]) => url === doi);
  assert.deepEqual(catalog.studies[index], [doi, 'Berg et al. — Sexual dimorphism in the complete Drosophila male central nervous system connectome (Cell, 2026)']);
  assert.equal(catalog.studies[index - 1][0], 'https://doi.org/10.1016/j.cell.2022.01.023');
  catalog.studies.splice(index, 1);
  return JSON.stringify(catalog, null, 2) + '\n';
}

// Opt in only from historical replays. An unrelated mutation remains visible
// to its original assertion; changes to a reviewed addition fail in the inverse.
export function rewindAnnualReviewFile(raw, file, strict = false) {
  raw = beforeNotables68File(raw, file, strict);
  const entry = findEntry(file);
  const text = file === 'src/data/methodology-sources.json' ? beforeMaleCnsStudy(raw.toString()) : raw.toString();
  if (!entry || !isAnnual(text)) return raw;
  if (strict) assert.equal(sha256(text), entry.afterSha256, `${file}: exact annual-review endpoint`);
  if (entry.encoding === 'json') {
    const { space, finalNewline } = entry.afterFormat;
    assert.equal(JSON.stringify(JSON.parse(text), null, space) + (finalNewline ? '\n' : ''), text, `${file}: canonical JSON`);
  }
  const prior = restoreReviewedFile(text, ANNUAL_REVIEW_DELTA, file);
  if (strict) assert.equal(sha256(prior), entry.beforeSha256);
  return prior;
}

export function rewindAnnualReviewRows(value, file) {
  value = beforeNotables68Rows(value, file);
  const entry = findEntry(file);
  if (!entry || !isAnnual(JSON.stringify(value))) return value;
  if (entry.encoding === 'json') return restoreReviewedDelta(value, entry.delta);
  assert.equal(file, timelineFile, 'Only the parsed timeline CSV has a historical row projection');
  const [change] = entry.delta.changes;
  const result = structuredClone(value);
  const decode = line => parseCsv(timelineHeader + '\n' + line)[0];
  assert.equal(result.length, change.afterLength - 2, `${file}: exact annual-review row count`);
  for (const edit of [...change.edits].reverse()) {
    const i = edit.afterIndex - 1;
    assert.deepEqual(result.slice(i, i + edit.after.length), edit.after.map(decode));
    result.splice(i, edit.after.length, ...edit.before.map(decode));
  }
  return result;
}

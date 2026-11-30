import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sha256, validateReviewedFilesFixture } from '../../scripts/qa/build-reviewed-delta.mjs';

// This checkpoint extends, rather than replaces, every earlier source/data lock.
const files = readFileSync(new URL('../fixtures/connectomics-selected-studies-file-delta.json', import.meta.url), 'utf8');
assert.equal(sha256(files), 'c3ec21772053a6186593d01c3f1812a3573913993dedb8e25546e621b22934b6');
export const SELECTED_STUDY_FILES = validateReviewedFilesFixture(JSON.parse(files));
const runtime = readFileSync(new URL('../fixtures/connectomics-selected-studies-runtime-delta.json', import.meta.url), 'utf8');
assert.equal(sha256(runtime), '8bdd541e824b5a7b13939135949d0cab13977eec2e0c7955471f0fe68fb58152');
export const SELECTED_STUDY_RUNTIME = JSON.parse(runtime);
for (const fixture of [SELECTED_STUDY_FILES, SELECTED_STUDY_RUNTIME]) assert.equal(fixture.baselineSha, 'a5931c3951a486ff6d2fab2393fc55f971589882');

export function currentSelectedStudyFileHash(file, originalHash) {
  const entry = SELECTED_STUDY_FILES.files.find(entry => entry.path === file);
  return entry?.beforeSha256 === originalHash ? entry.afterSha256 : originalHash;
}

const catalogEntries = SELECTED_STUDY_FILES.files.find(file => file.path === 'src/data/methodology-sources.json').delta.changes[0].edits[0].after;
/** Current raw catalog acceptance checks all three exact additions before finance identity. */
export function withoutSelectedStudyCatalog(catalog) {
  const result = structuredClone(catalog);
  assert.equal(catalogEntries.length, 3);
  assert.deepEqual(result.studies.slice(0, 3), catalogEntries, 'Three exact selected-study source additions in order');
  for (const [url] of catalogEntries) assert.equal(result.studies.filter(([href]) => href === url).length, 1, url);
  result.studies.splice(0, 3);
  return result;
}

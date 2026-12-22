import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { restoreReviewedFile, sha256, validateReviewedFilesFixture } from '../../scripts/qa/build-reviewed-delta.mjs';

// Generated ONLY from the fixed accepted PR/main/base objects by
// build-pr144-main-fixture.py. No candidate files or runtime Git reads.
export const PR144_MAIN_INTEGRATION = validateReviewedFilesFixture(JSON.parse(readFileSync(new URL('../fixtures/pr144-main-copy-integration.json', import.meta.url), 'utf8')));
assert.equal(PR144_MAIN_INTEGRATION.baselineSha, 'df97d0d70736465657ac50bc9569bbc1b60e6095');
// A separate edge for the Nov 30 accepted parents. The original edge above and
// all historical copy/source archives stay immutable. Generated without HEAD
// or candidate reads by build-pr144-nov30-copy-fixture.py.
const currentText = readFileSync(new URL('../fixtures/pr144-main-copy-integration-20261130.json', import.meta.url), 'utf8');
assert.equal(sha256(currentText), 'c37b09fdac1a456b5f2f63a6391a7eeaf0a73b3a8772d4d91b15966b187403a2');
export const PR144_CURRENT_MAIN_INTEGRATION = validateReviewedFilesFixture(JSON.parse(currentText));
assert.equal(PR144_CURRENT_MAIN_INTEGRATION.baselineSha, 'a5931c3951a486ff6d2fab2393fc55f971589882');
assert.deepEqual(PR144_CURRENT_MAIN_INTEGRATION.files.map(file => file.path), PR144_MAIN_INTEGRATION.files.map(file => file.path).filter(file => !['src/app/funding/page.tsx', 'src/app/milestones/page.tsx'].includes(file)));
for (const file of PR144_CURRENT_MAIN_INTEGRATION.files) {
  assert.equal(file.encoding, 'lines', 'Only exact PR-only code differences, not scientific/source fixtures');
  if (!['src/components/draft-chart-plot.tsx', 'src/components/publication-charts.tsx'].includes(file.path)) {
    assert.deepEqual(file, PR144_MAIN_INTEGRATION.files.find(old => old.path === file.path), file.path + ': unchanged accepted PR edge');
  }
}
const publicationText = readFileSync(new URL('../fixtures/pr144-publication-copy-main-delta-20261130.json', import.meta.url), 'utf8');
assert.equal(sha256(publicationText), '82f1c59e65af8e4d60c95c6576d8c44ba02c6b632e4d8f734632d6e419bc5163');
export const PUBLICATION_COPY_MAIN_DELTA = validateReviewedFilesFixture(JSON.parse(publicationText));
assert.equal(PUBLICATION_COPY_MAIN_DELTA.baselineSha, PR144_MAIN_INTEGRATION.baselineSha);
assert.deepEqual(PUBLICATION_COPY_MAIN_DELTA.files.map(file => file.path), ['src/components/publication-charts.tsx']);
assert.equal(PUBLICATION_COPY_MAIN_DELTA.files[0].encoding, 'lines');
assert.equal(PUBLICATION_COPY_MAIN_DELTA.files[0].afterSha256, PR144_CURRENT_MAIN_INTEGRATION.files.find(file => file.path === 'src/components/publication-charts.tsx').beforeSha256);
export function currentPublicationCopyHash(file, originalHash) {
  const edge = PUBLICATION_COPY_MAIN_DELTA.files.find(entry => entry.path === file);
  if (!edge) return originalHash;
  assert.equal(edge.beforeSha256, originalHash, file + ': independently frozen copy endpoint');
  return edge.afterSha256;
}
export const restoreBeforePublicationCopyMain = (text, file) => restoreReviewedFile(text, PUBLICATION_COPY_MAIN_DELTA, file);
const neuronText = readFileSync(new URL('../fixtures/pr144-neuron-main-integration-20261130.json', import.meta.url), 'utf8');
assert.equal(sha256(neuronText), '630ee51155d043a1b8f9ca210fd32374c134035f8423dcf58559608667ba9bce');
export const PR144_NEURON_MAIN_INTEGRATION = validateReviewedFilesFixture(JSON.parse(neuronText));
assert.equal(PR144_NEURON_MAIN_INTEGRATION.baselineSha, PR144_CURRENT_MAIN_INTEGRATION.baselineSha);
assert.deepEqual(PR144_NEURON_MAIN_INTEGRATION.files.map(file => file.path), ['src/lib/field-velocity/navigation.ts', 'src/lib/chart-export.ts', 'src/lib/neuron-reference-url.ts']);
const runtimeText = readFileSync(new URL('../fixtures/pr144-copy-runtime-delta-20261130.json', import.meta.url), 'utf8');
assert.equal(sha256(runtimeText), '05a267d76b85e3571200ebd989d78d504d412edcaa9749334c299e12e9e6c60d');
export const PR144_COPY_RUNTIME_DELTA = validateReviewedFilesFixture(JSON.parse(runtimeText));
assert.equal(PR144_COPY_RUNTIME_DELTA.baselineSha, 'bb8b49293c5f7722f7fb880931d64a60054f5888');
assert.deepEqual(PR144_COPY_RUNTIME_DELTA.files.map(file => file.path), ['src/components/draft-chart-plot.tsx', 'src/components/draft-chart-plot.css', 'src/components/performance-curves.tsx', 'src/components/publication-charts.tsx', 'src/lib/chart-export.ts']);
for (const fixture of [PR144_NEURON_MAIN_INTEGRATION, PR144_COPY_RUNTIME_DELTA]) for (const file of fixture.files) assert.equal(file.encoding, 'lines', 'Code-only compatibility edges');
// Rewind only the two exact presentation files to the immediate pre-label
// revision. The older PR144 archive and all original goldens remain unchanged.
const studyLabelText = readFileSync(new URL('../fixtures/connectome-study-label-runtime-delta.json', import.meta.url), 'utf8');
assert.equal(sha256(studyLabelText), 'a018cd69f2a5b5a87be8dfa4507669627dbc792db44fd67ae56449c812b2888e');
export const CONNECTOME_STUDY_LABEL_DELTA = validateReviewedFilesFixture(JSON.parse(studyLabelText));
assert.equal(CONNECTOME_STUDY_LABEL_DELTA.baselineSha, 'c23c6f2eb207378ac985df558952ea834a70ca3c');
assert.deepEqual(CONNECTOME_STUDY_LABEL_DELTA.files.map(file => file.path), ['src/components/draft-chart-plot.tsx', 'src/lib/chart-export.ts']);
const recordingLabelText = readFileSync(new URL('../fixtures/recording-dataset-label-runtime-delta.json', import.meta.url), 'utf8');
assert.equal(sha256(recordingLabelText), 'c197eec723d831c4bdbf12e9d8e2554b62548b8610d45532d33eee9dbe763063');
export const RECORDING_DATASET_LABEL_DELTA = validateReviewedFilesFixture(JSON.parse(recordingLabelText));
assert.equal(RECORDING_DATASET_LABEL_DELTA.baselineSha, '76de87c97fed6a4d14731757963e8ac96d201577');
assert.deepEqual(RECORDING_DATASET_LABEL_DELTA.files.map(file => file.path), ['src/components/draft-chart-plot.tsx', 'src/components/chart-modal-slots.tsx']);
assert.equal(RECORDING_DATASET_LABEL_DELTA.files[0].beforeSha256, CONNECTOME_STUDY_LABEL_DELTA.files[0].afterSha256);
export const restoreBeforeRecordingLabels = (text, file) => restoreReviewedFile(text, RECORDING_DATASET_LABEL_DELTA, file);
export const restoreCopyRuntimeSource = (text, file) => restoreReviewedFile(restoreReviewedFile(restoreBeforeRecordingLabels(text, file), CONNECTOME_STUDY_LABEL_DELTA, file), PR144_COPY_RUNTIME_DELTA, file);
const credit = JSON.parse(readFileSync(new URL('../fixtures/pr144-source-credit.json', import.meta.url), 'utf8'));
assert.equal(credit.pr, '85ceb1a0d55e0d2a139b3d1105a577b2497b0f1c');
assert.equal(credit.main, PR144_MAIN_INTEGRATION.baselineSha);
export function restorePr144Integration(text, path) {
  text = restoreCopyRuntimeSource(text, path);
  if (path === 'src/data/methodology-sources.json') {
    const data = JSON.parse(text);
    for (const [category, entry] of credit.additions) {
      const matches = data[category].filter(row => row[0] === entry[0]);
      assert.deepEqual(matches, [entry], 'Only the exact PR-only PMC1564115 source credit is normalized');
      data[category].splice(data[category].findIndex(row => row[0] === entry[0]), 1);
    }
    // Retain formatting and every non-credit byte; don't reserialize the file.
    const block = '    ' + JSON.stringify(credit.additions[0][1], null, 2).replaceAll('\n', '\n    ') + ',\n';
    assert.equal(text.split(block).length, 2, 'Exact original credit bytes occur once');
    return text.replace(block, '');
  }
  return restoreReviewedFile(restoreReviewedFile(text, PR144_CURRENT_MAIN_INTEGRATION, path), PR144_NEURON_MAIN_INTEGRATION, path);
}

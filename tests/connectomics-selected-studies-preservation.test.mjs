import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sha256 } from '../scripts/qa/build-reviewed-delta.mjs';
import { DRAFT_CHART_EVIDENCE } from '../src/data/draft-chart-observations.ts';
import { METRIC_CHART_EVIDENCE } from '../src/data/metric-chart-visibility.ts';
import { beforeSelectedConnectomicsStudies, beforeSelectedConnectomicsFile } from './helpers/connectomics-selected-studies-baseline.mjs';
import { SELECTED_STUDY_FILES, SELECTED_STUDY_RUNTIME, currentSelectedStudyFileHash, withoutSelectedStudyCatalog } from './helpers/connectomics-selected-studies-current.mjs';

const allPlots = evidence => Object.values(evidence).flatMap(entry => entry.plots);
const pointIds = ['nguyen-cerebellum-volume-2022', 'banc-neurons-2026', 'banc-synapses-v2-2026', 'nguyen-cerebellum-synapses-2022', 'kuan-ppc-matched-cells-2024'];
const hash = evidence => sha256(JSON.stringify(evidence));

for (const [mode, evidence] of [['draft', DRAFT_CHART_EVIDENCE], ['metric', METRIC_CHART_EVIDENCE]]) {
  test(`${mode}: five exact additions and two export flags reverse to the independently captured a593 runtime without changing older values`, () => {
    const original = structuredClone(evidence);
    const delta = SELECTED_STUDY_RUNTIME.runtime[mode];
    assert.deepEqual(delta.points.map(entry => entry.point.id), pointIds);
    assert.deepEqual(delta.plots.map(entry => entry.id), ['largest-connectome-synapses', 'paired-manual']);
    assert.equal(hash(evidence), delta.afterSha256);
    const previous = beforeSelectedConnectomicsStudies(evidence);
    assert.equal(hash(previous), delta.beforeSha256);
    assert.deepEqual(evidence, original);
    for (const old of allPlots(previous)) {
      const current = allPlots(evidence).find(plot => plot.id === old.id);
      assert.deepEqual(current.points.filter(point => !pointIds.includes(point.id)), old.points, `${old.id}: every historical field and its order`);
    }
    for (const [id, count] of [['tissue-cm3', 9], ['largest-connectome-neurons', 11], ['largest-connectome-synapses', 6], ['paired-manual', 4]]) {
      assert.equal(allPlots(evidence).find(plot => plot.id === id).points.length, count, id);
    }
    const newPoints = allPlots(evidence).flatMap(plot => plot.points.filter(point => pointIds.includes(point.id)));
    assert.equal(newPoints.length, 5);
    assert.ok(newPoints.every(point => Number.isFinite(point.y) && point.y > 0 && new URL(point.sourceUrl).search === ''));
    assert.ok(!allPlots(evidence).filter(plot => ['tissue-cm3', 'public-data-size'].includes(plot.id)).some(plot => plot.points.some(point => point.id.startsWith('banc-'))));
  });

  test(`${mode}: mutations, removals, duplicates, relocation and unexpected fields of all five added points fail the exact delta`, () => {
    for (const id of pointIds) {
      const point = allPlots(evidence).flatMap(plot => plot.points).find(point => point.id === id);
      for (const field of [...Object.keys(point), 'UNREVIEWED']) {
        const mutant = structuredClone(evidence);
        const target = allPlots(mutant).flatMap(plot => plot.points).find(point => point.id === id);
        target[field] = typeof target[field] === 'number' ? target[field] + 1 : `${target[field] ?? ''} MUTATED`;
        assert.throws(() => beforeSelectedConnectomicsStudies(mutant), undefined, `${id}.${field}`);
      }
      for (const action of ['remove', 'duplicate', 'relocate']) {
        const mutant = structuredClone(evidence);
        const plots = allPlots(mutant), plot = plots.find(plot => plot.points.some(point => point.id === id));
        const target = plot.points.find(point => point.id === id);
        if (action !== 'duplicate') plot.points = plot.points.filter(point => point.id !== id);
        if (action === 'duplicate') plot.points.push(target);
        if (action === 'relocate') plots.find(other => other.id !== plot.id).points.push(target);
        assert.throws(() => beforeSelectedConnectomicsStudies(mutant), undefined, `${id}: ${action}`);
      }
    }
    for (const plotId of ['largest-connectome-synapses', 'paired-manual']) {
      const mutant = structuredClone(evidence);
      allPlots(mutant).find(plot => plot.id === plotId).exportPointKey = false;
      assert.throws(() => beforeSelectedConnectomicsStudies(mutant));
    }
  });

  test(`${mode}: unlisted old numeric, source, date, quote and note mutations survive reversal and fail the unchanged a593 golden`, () => {
    for (const field of ['x', 'y', 'sourceUrl', 'sourceTitle', 'dateLabel', 'quote', 'note']) {
      const mutant = structuredClone(evidence);
      const target = allPlots(mutant).flatMap(plot => plot.points).find(point => point.id === 'flywire-neurons');
      target[field] = typeof target[field] === 'number' ? target[field] + 1 : `${target[field]} MUTATED`;
      assert.notEqual(hash(beforeSelectedConnectomicsStudies(mutant)), SELECTED_STUDY_RUNTIME.runtime[mode].beforeSha256, field);
    }
    const mutant = structuredClone(evidence);
    allPlots(mutant)[0].points.push({ ...allPlots(mutant)[0].points[0], id: 'unexpected-sixth-checkpoint' });
    assert.notEqual(hash(beforeSelectedConnectomicsStudies(mutant)), SELECTED_STUDY_RUNTIME.runtime[mode].beforeSha256);
  });
}

test('the three exact source/catalog/presentation file deltas preserve historical byte hashes and reject unlisted file mutations', () => {
  assert.deepEqual(SELECTED_STUDY_FILES.files.map(file => file.path), ['src/data/draft-chart-observations.ts', 'src/data/methodology-sources.json', 'src/components/draft-chart-plot.tsx']);
  for (const file of SELECTED_STUDY_FILES.files) {
    const text = readFileSync(file.path, 'utf8');
    assert.equal(sha256(text), file.afterSha256);
    assert.equal(sha256(beforeSelectedConnectomicsFile(text, file.path)), file.beforeSha256);
    assert.equal(currentSelectedStudyFileHash(file.path, file.beforeSha256), file.afterSha256);
    assert.equal(currentSelectedStudyFileHash(file.path, 'a'.repeat(64)), 'a'.repeat(64));
    const mutated = file.encoding === 'json' ? JSON.stringify({ ...JSON.parse(text), UNREVIEWED: true }) : text.replace('import ', '/* UNREVIEWED */ import ');
    assert.notEqual(sha256(beforeSelectedConnectomicsFile(mutated, file.path)), file.beforeSha256);
  }
  const catalog = JSON.parse(readFileSync('src/data/methodology-sources.json', 'utf8'));
  const original = structuredClone(catalog);
  const previous = withoutSelectedStudyCatalog(catalog);
  assert.deepEqual(catalog, original);
  assert.deepEqual(previous, JSON.parse(beforeSelectedConnectomicsFile(JSON.stringify(catalog), 'src/data/methodology-sources.json')));
  for (const change of [
    value => { value.studies[0][1] += ' MUTATED'; },
    value => { value.studies.shift(); },
    value => { value.studies.push(value.studies[0]); },
    value => { value.studies.reverse(); },
  ]) {
    const mutant = structuredClone(catalog); change(mutant);
    assert.throws(() => withoutSelectedStudyCatalog(mutant));
  }
});

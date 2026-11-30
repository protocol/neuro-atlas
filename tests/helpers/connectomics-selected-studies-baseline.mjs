import assert from 'node:assert/strict';
import { restoreReviewedFile } from '../../scripts/qa/build-reviewed-delta.mjs';
import { SELECTED_STUDY_FILES, SELECTED_STUDY_RUNTIME } from './connectomics-selected-studies-current.mjs';

const one = (items, id) => {
  const matches = items.filter(item => item.id === id);
  assert.equal(matches.length, 1, `${id}: exactly one checkpoint identity`);
  return matches[0];
};

/** Opt-in historical reader: validate every added field, then reverse only five points and two flags. */
export function beforeSelectedConnectomicsStudies(evidence) {
  const result = structuredClone(evidence);
  const mode = result['Neural recording hours collected over time']?.plots.some(plot => plot.id === 'recording-hours') || Object.hasOwn(result, 'Connectomics imaging cost efficiency') ? 'metric' : 'draft';
  const delta = SELECTED_STUDY_RUNTIME.runtime[mode];
  const plots = Object.values(result).flatMap(entry => entry.plots);
  for (const change of delta.points) {
    const plot = one(plots, change.plotId);
    const point = one(plots.flatMap(plot => plot.points), change.point.id);
    assert.deepEqual(point, change.point, `${point.id}: exact source-backed selected checkpoint`);
    assert.ok(plot.points.includes(point), `${point.id}: exact plot placement`);
    plot.points = plot.points.filter(point => point.id !== change.point.id);
  }
  for (const change of delta.plots) {
    const plot = one(plots, change.id);
    for (const [field, value] of Object.entries(change.after)) {
      assert.deepEqual(plot[field], value, `${plot.id}.${field}: exact export-key addition`);
      if (Object.hasOwn(change.before, field)) plot[field] = structuredClone(change.before[field]);
      else delete plot[field];
    }
  }
  return result;
}

export const beforeSelectedConnectomicsFile = (text, file) => restoreReviewedFile(text, SELECTED_STUDY_FILES, file);

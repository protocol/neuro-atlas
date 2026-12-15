import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const title = 'Neural recording hours collected over time';
const id = 'meta-ubm-pretraining';
const pointId = `${id}-2026-12-09`;
const label = 'Meta FAIR UBM · pooled human training corpus';
const note = `\n\n${label}: Meta FAIR pooled previously published human recordings across five modalities for model training. Treat the pooled hours as a separate comparison because they can overlap other datasets.`;
const sha = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

// Historical suites remove only the exact reviewed new observation, not any change to older records.
export function beforeUbmAddition(evidence) {
  const copy = structuredClone(evidence);
  const chart = copy[title];
  if (!chart) return copy;
  assert.equal(chart.summary, 'Reported recording durations across selected datasets and disclosures, including human and nonhuman primate training corpora, with access and reuse distinguished.');
  chart.summary = 'Reported recording durations across selected intracortical, scalp EEG, intracranial, fMRI, and primate training datasets, with access and reuse distinguished.';
  const plot = chart.plots.find(item => item.id === 'recording-hours');
  if (plot) {
    assert.equal(plot.points.filter(point => point.id === pointId).length, 1);
    assert.equal(sha(plot.points.at(-1)), '675baa76e4d5d175086aa58d308823e45b9b9bdbb7ef6dcd812921a67e0d6add', 'Exact appended UBM observation');
    plot.points.pop();
    assert.equal(plot.legend.filter(entry => entry.label === label).length, 1);
    assert.deepEqual(plot.legend.pop(), { label, color: '#68519a', marker: 'diamond' });
    assert.ok(plot.seriesNote.endsWith(note));
    plot.seriesNote = plot.seriesNote.slice(0, -note.length);
  } else {
    assert.equal(chart.plots.filter(item => item.id === id).length, 1);
    assert.equal(sha(chart.plots.at(-1)), '587c9d493755125cbcfc77416111cd4a93d3d76e16bfdfd4b070263cac8da225', 'Exact appended UBM source plot');
    chart.plots.pop();
  }
  return copy;
}

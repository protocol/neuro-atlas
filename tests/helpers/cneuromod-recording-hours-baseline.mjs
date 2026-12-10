import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const title = 'Neural recording hours collected over time';
const id = 'cneuromod-fmri-decoder-subset';
const label = 'CNeuroMod subset · human fMRI, open access';
const note = `\n\n${label}: Four participants’ previously collected human fMRI from the public Algonauts challenge subset of CNeuroMod, reported in the Brain Perception Decoder study.`;
const sha = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

// Strip only the exact December addition before applying older historical checks.
export function beforeCNeuroModAddition(evidence) {
  const copy = structuredClone(evidence);
  const chart = copy[title];
  if (!chart) return copy;
  assert.equal(chart.summary, 'Reported recording durations across selected intracortical, scalp EEG, intracranial, fMRI, and primate training datasets, with access and reuse distinguished.');
  chart.summary = 'Reported recording durations across selected intracortical, scalp EEG, intracranial and primate training datasets, with access and reuse distinguished.';
  const plot = chart.plots.find(plot => plot.id === 'recording-hours');
  if (plot) {
    assert.equal(plot.points.filter(point => point.id === `${id}-2026-12-10`).length, 1);
    assert.equal(sha(plot.points.at(-1)), 'b5972c1cb28370d78e2bb6bf9abe1df48e18c54973213c6766a265b6687f04ce', 'Exact appended CNeuroMod observation');
    plot.points.pop();
    assert.equal(plot.legend.filter(entry => entry.label === label).length, 1);
    assert.deepEqual(plot.legend.pop(), { label, color: '#aa493a' });
    assert.ok(plot.seriesNote.endsWith(note));
    plot.seriesNote = plot.seriesNote.slice(0, -note.length);
  } else {
    assert.equal(chart.plots.filter(plot => plot.id === id).length, 1);
    assert.equal(sha(chart.plots.at(-1)), 'd4ccce7f2697af63bfd62fd4889e42f585ade4d125b45006de27c3b674d6c34d', 'Exact appended CNeuroMod source plot');
    chart.plots.pop();
  }
  return copy;
}

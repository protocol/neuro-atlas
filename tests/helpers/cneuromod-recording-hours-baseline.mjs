import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { beforeUbmAddition } from './ubm-recording-hours-baseline.mjs';

const title = 'Neural recording hours collected over time';
const id = 'cneuromod-fmri-decoder-subset';
const label = 'CNeuroMod subset · human fMRI, open access';
const note = `\n\n${label}: Four participants’ previously collected human fMRI from the public Algonauts challenge subset of CNeuroMod, reported in the Brain Perception Decoder study.`;
const sha = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

// Strip only the exact December addition before applying older historical checks.
export function beforeCNeuroModAddition(evidence) {
  const copy = beforeUbmAddition(evidence);
  const chart = copy[title];
  if (!chart) return copy;
  assert.equal(chart.summary, 'Reported recording durations across selected intracortical, scalp EEG, intracranial, fMRI, and primate training datasets, with access and reuse distinguished.');
  chart.summary = 'Reported recording durations across selected intracortical, scalp EEG, intracranial and primate training datasets, with access and reuse distinguished.';
  const plot = chart.plots.find(plot => plot.id === 'recording-hours');
  if (plot) {
    assert.equal(plot.points.filter(point => point.id === `${id}-2026-12-10`).length, 1);
    assert.equal(sha(plot.points.at(-1)), 'db1ffc25c54ac43f100bafccb1b79006e83ed5abddf3274e379c4edeea7f8284', 'Exact appended CNeuroMod observation');
    plot.points.pop();
    assert.equal(plot.legend.filter(entry => entry.label === label).length, 1);
    assert.deepEqual(plot.legend.pop(), { label, color: '#aa493a' });
    assert.ok(plot.seriesNote.endsWith(note));
    plot.seriesNote = plot.seriesNote.slice(0, -note.length);
  } else {
    assert.equal(chart.plots.filter(plot => plot.id === id).length, 1);
    assert.equal(sha(chart.plots.at(-1)), '98b3805200713c2a2ae4a2b8b1edb0a90a1ef9ff81af0ed8b6813cf68c045860', 'Exact appended CNeuroMod source plot');
    chart.plots.pop();
  }
  return copy;
}

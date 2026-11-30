import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { mount, click } from './modal-helpers.mjs';
import { FieldVelocityGraphDetail } from '../src/components/field-velocity-graph.tsx';
import { fieldVelocityGraph } from '../src/data/field-velocity-links.ts';
import { whenChartRegistered, withGraphExport, registerChart } from '../src/lib/chart-export-api.ts';
import { buildChartImage } from '../src/lib/chart-export.ts';
import { ALL_NEURON_REFERENCES } from '../src/lib/neuron-reference-url.ts';
globalThis.React = React;
const entry = fieldVelocityGraph('metric-panel-largest-connectome-neurons');
const path = '/field-velocity/' + entry.slug;
const onUrl = path + '?neuronRefs=' + encodeURIComponent(ALL_NEURON_REFERENCES);
const mountNeuron = on => mount(React.createElement(FieldVelocityGraphDetail, { entry }), '', w => w.history.replaceState({}, '', on ? onUrl : path));
for (const startOn of [true, false]) test(`queued neuron image rejects reference ${startOn ? 'on→off' : 'off→on'} instead of mislabeling its link`, async () => {
  const cleanup = await mountNeuron(startOn);
  let release, dispose, blocker;
  try {
    let start;
    const started = new Promise(resolve => { start = resolve; });
    const gate = new Promise(resolve => { release = resolve; });
    dispose = registerChart('citation-latency', { title: 'Queue gate only', getChart() { throw new Error('Not a scientific chart fixture'); } });
    blocker = withGraphExport('citation-latency', () => { start(); return gate; });
    await started;
    const requested = window.location.href;
    const queued = withGraphExport(entry.target, (get, url) => buildChartImage(get(), url)).then(image => ({ image }), error => ({ error }));
    await click(document.querySelector('[data-neuron-reference-toggle]'));
    assert.equal(document.querySelector('[data-neuron-reference-toggle]').getAttribute('aria-checked'), String(!startOn));
    release(); await blocker; dispose(); dispose = undefined;
    const result = await queued;
    assert.ok(result.error, 'A changed reference selection must reject the stale queued image');
    assert.match(result.error.message, /reference.*changed|state.*changed/i);
    assert.notEqual(window.location.href, requested);
  } finally { release?.(); if (blocker) await blocker; dispose?.(); await cleanup(); }
});
test('old neuron registration cannot serialize a newly rendered reference selection', async () => {
  const cleanup = await mountNeuron(false);
  try {
    const oldSpec = (await whenChartRegistered(entry.target)).getChart();
    await click(document.querySelector('[data-neuron-reference-toggle]'));
    assert.throws(() => buildChartImage(oldSpec, window.location.href), /reference.*changed|state.*changed/i);
    const currentSpec = (await whenChartRegistered(entry.target)).getChart();
    assert.ok(new URL(buildChartImage(currentSpec, window.location.href).url).searchParams.has('neuronRefs'));
  } finally { await cleanup(); }
});
test('neuron URL/render gap rejects before registration catches up; settled off remains exportable', async () => {
  const cleanup = await mountNeuron(false);
  try {
    const offSpec = (await whenChartRegistered(entry.target)).getChart();
    const requested = new URL(onUrl, window.location.href).href;
    assert.throws(() => buildChartImage(offSpec, requested), /reference.*changed|state.*changed/i);
    assert.equal(new URL(buildChartImage(offSpec, window.location.href).url).searchParams.has('neuronRefs'), false);
  } finally { await cleanup(); }
});

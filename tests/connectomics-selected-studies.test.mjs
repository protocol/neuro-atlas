import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { canonicalSource } from './helpers/methodology-source-inventory.mjs';
import React from 'react';
import { JSDOM } from 'jsdom';
import { DRAFT_CHART_EVIDENCE } from '../src/data/draft-chart-observations.ts';
import { METRIC_CHART_EVIDENCE } from '../src/data/metric-chart-visibility.ts';
import { canonicalPerformanceAnchor } from '../src/data/field-velocity-links.ts';
import { DraftChartPanel } from '../src/components/draft-chart-panel.tsx';
import { buildChartImage } from '../src/lib/chart-export.ts';
import { whenChartRegistered } from '../src/lib/chart-export-api.ts';
import { mount } from './modal-helpers.mjs';

globalThis.React = React;
const plots = evidence => Object.values(evidence).flatMap(entry => entry.plots);
const selected = (evidence, id) => plots(evidence).find(plot => plot.id === id);

async function sourceObservation({ plotId, id, values, source, quote, scope, image, imageAbsent = [] }) {
  const plot = selected(METRIC_CHART_EVIDENCE, plotId);
  const point = plot.points.find(point => point.id === id);
  assert.ok(point, `Missing source-backed ${id}`);
  assert.deepEqual([point.x, point.y, point.qualifier, point.dateLabel], values);
  assert.equal(point.sourceUrl, `https://www.nature.com/articles/${source}`);
  assert.match(point.quote, quote);
  for (const pattern of scope) assert.match(point.note, pattern);
  assert.deepEqual(selected(DRAFT_CHART_EVIDENCE, plotId).points.find(p => p.id === id), point);
  assert.equal(plot.connections, undefined, 'Study-specific scatter, without an inferred growth fit');
  assert.equal(plot.referenceTrendline, undefined);
  const anchor = `metric-panel-${plotId}`;
  const cleanup = await mount(React.createElement(DraftChartPanel, { plot, anchor }), `#${canonicalPerformanceAnchor(anchor)}`);
  let output;
  try {
    const modal = document.querySelector('dialog[open]');
    assert.ok(modal.querySelector(`[data-source-observation="${id}"]`));
    const row = [...modal.querySelectorAll('tbody tr')].find(row => row.textContent.includes(point.label));
    assert.ok(row, `${id}: visible source table row`);
    assert.ok(row.textContent.includes(point.note));
    assert.equal(row.querySelector('blockquote').textContent, point.quote);
    assert.ok(row.querySelector(`a[href="${point.sourceUrl}"]`));
    const download = modal.querySelector('[data-selected-plot-json]');
    if (download) {
      const data = JSON.parse(decodeURIComponent(download.href.split('charset=utf-8,')[1]));
      assert.deepEqual(data.points.find(p => p.id === id), point);
    }
    const specification = (await whenChartRegistered(anchor)).getChart();
    assert.equal(specification.svg, modal.querySelector('.draft-plot-svg'));
    output = new JSDOM(buildChartImage(specification, window.location.href).svg, { contentType: 'image/svg+xml' });
    const entries = [...output.window.document.querySelectorAll('[data-export-point-key-entry]')].map(entry => [...entry.querySelectorAll('text')].map(text => text.textContent).join(' '));
    const key = entries.find(text => text.includes(point.exportAnnotation));
    assert.ok(key, `${id}: source-specific image key is visible SVG text, not just metadata`);
    for (const pattern of image) assert.match(key, pattern);
    for (const pattern of imageAbsent) assert.doesNotMatch(key, pattern);
    assert.ok(output.window.document.querySelector('desc').textContent.includes(point.exportNote));
  } finally { output?.window.close(); await cleanup(); }
}

test('all three canonical paper sources appear exactly once in the public study catalog', () => {
  const catalog = JSON.parse(readFileSync('src/data/methodology-sources.json', 'utf8'));
  for (const suffix of ['s41586-026-10735-w', 's41586-024-07088-7', 's41586-022-05471-w']) {
    const url = canonicalSource(`https://www.nature.com/articles/${suffix}`);
    assert.equal(catalog.studies.filter(([href]) => href === url).length, 1, url);
  }
});

test('Nguyen retains the published greater-than analyzed-synapse headline and keeps components as audit context', async () => {
  await sourceObservation({
    plotId: 'largest-connectome-synapses', id: 'nguyen-cerebellum-synapses-2022',
    values: [2022, 150000, '>', '2022-11-23 · online publication'], source: 's41586-022-05471-w',
    quote: /analysed more than 150,000 synapses/,
    scope: [/116,571.*34,932.*151,503.*audit context/i, /partial.*adult mouse.*vermis.*lobule V/i, /2023-01-19.*issue/, /cell bodies.*boutons.*parallel.fiber.*unique.neuron/i],
    image: [/2022 online.*2023 issue/, />150,000 analyzed synapses/, /partial adult mouse vermis.*lobule V/, /116,571.*34,932.*151,503.*context/],
  });
  const neurons = selected(METRIC_CHART_EVIDENCE, 'largest-connectome-neurons');
  assert.ok(neurons.points.every(point => !point.sourceUrl?.includes('s41586-022-05471-w')), 'Mixed cell/object figure is not a unique-neuron cohort');
});

test('Nguyen preserves approximate partial-cerebellum tissue volume with 2022 online rather than 2023 issue basis', async () => {
  await sourceObservation({
    plotId: 'tissue-cm3', id: 'nguyen-cerebellum-volume-2022',
    values: [2022, 0.000028, '≈', '2022-11-23 · online publication'], source: 's41586-022-05471-w',
    quote: /approximately 28 million μm³/,
    scope: [/0\.000028 cm³.*0\.028 mm³.*28 million µm³/, /partial.*adult mouse.*vermis.*lobule V/i, /2023-01-19.*issue/, /37\.2.trillion.voxel.*separate/i],
    image: [/2022 online.*2023 issue/, /≈0\.000028 cm³.*0\.028 mm³.*28 million µm³/, /partial adult mouse vermis.*lobule V/],
  });
});

test('Kuan keeps 140 same-mouse PPC functionally matched cells distinct from volume and synapses', async () => {
  await sourceObservation({
    plotId: 'paired-manual', id: 'kuan-ppc-matched-cells-2024',
    values: [2024, 140, undefined, '2024-02-21 · online publication'], source: 's41586-024-07088-7',
    quote: /124.*pyramidal.*16.*non-pyramidal/,
    scope: [/124 pyramidal.*16 non-pyramidal/, /one mouse.*posterior parietal cortex/i, /two-photon calcium.*EM.*decision/i, /within.volume.*axon.*dendrite/i, /0\.1 mm³.*233 synapses.*separate/i, /2024-03-14.*issue/],
    image: [/2024.*140 matched cells.*124.*16/, /one mouse PPC.*two-photon calcium.*EM.*decision/, /within.volume axons.*dendrites/, /0\.1 mm³.*233 synapses.*separate/],
  });
});

test('BANC v2 preserves detected-link scope, attachment completeness and the alternate same-specimen version', async () => {
  await sourceObservation({
    plotId: 'largest-connectome-synapses', id: 'banc-synapses-v2-2026',
    values: [2026, 218460852, undefined, '2026-06-08 · online publication'], source: 's41586-026-10735-w',
    quote: /218,460,852 synaptic links \(pre-post connections\)/,
    scope: [/synapses_v2/, /18%.*both sides/, /74%.*presynaptic.*23%.*postsynaptic/, /259,409,001.*same.specimen.*alternate.*overlapping/i, /lamina and ocellar ganglion.*absent/i],
    image: [/2026.*v2.*218,460,852 detected pre.post links/, /18% both sides.*74% pre.*23% post/, /lamina.*ocellar ganglion absent/],
    imageAbsent: [/259,409,001|v3/],
  });
});

test('BANC preserves the combined proofread and roughly proofread neuron cohort through the active chart and image key', async () => {
  await sourceObservation({
    plotId: 'largest-connectome-neurons', id: 'banc-neurons-2026',
    values: [2026, 155916, undefined, '2026-06-08 · online publication'], source: 's41586-026-10735-w',
    quote: /proofread and roughly proofread neurons \(totalling 155,916\)/,
    scope: [/adult female.*brain.*ventral nerve cord/i, /combined.*150,841.*5,075/i, /lamina and ocellar ganglion.*absent/i, /publication.*release/i],
    image: [/2026.*155,916.*proofread\/roughly proofread/, /female fly brain.*cord/, /lamina.*ocellar ganglion absent/],
  });
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import { DRAFT_CHART_EVIDENCE } from '../src/data/draft-chart-observations.ts';
import { METRIC_CHARTS, METRIC_CHART_EVIDENCE, RETIRED_METRIC_PLOT_IDS, isVisibleMetric } from '../src/data/metric-chart-visibility.ts';
import { CONNECTOMICS_BACKFILL } from '../src/data/connectomics-backfill.ts';
import { DraftChartPlot, DraftEventTimeline } from '../src/components/draft-chart-plot.tsx';
import { beforeFafbAttribution, preAttributionBytes, preAttributionEvidence } from './helpers/fafb-attribution-baseline.mjs';
import { withoutConnectomicsBackfill } from './helpers/connectomics-provenance-baseline.mjs';
import { beforeExaspimReferenceCorrection } from './helpers/exaspim-reference-baseline.mjs';

globalThis.React = React;
const bytes = readFileSync('src/data/draft-chart-evidence.json');
const raw = JSON.parse(bytes);
// This suite pins the original curated scientific corpus and its copy rewrite.
// The additive BCI corpus and approved acquisition projection have separate
// contracts; neither may silently regenerate the unchanged scientific golden.
const legacyMetricEvidence = Object.fromEntries(Object.entries(METRIC_CHART_EVIDENCE).filter(([title]) => title !== 'BCI communication rates over time'));
const unchangedMetricEvidence = Object.fromEntries(Object.entries(legacyMetricEvidence).filter(([title]) => title !== 'Connectomics imaging cost efficiency'));
const charts = METRIC_CHARTS.filter(chart => chart.title !== 'BCI communication rates over time' && isVisibleMetric(chart));
const plots = charts.flatMap(chart => METRIC_CHART_EVIDENCE[chart.title].plots);
const plot = id => plots.find(item => item.id === id);
const point = id => plots.flatMap(item => item.points).find(item => item.id === id);
const omit = (object, fields) => Object.fromEntries(Object.entries(object).filter(([key]) => !fields.includes(key)));
const digest = value => createHash('sha256').update(value).digest('hex');
const backfillIds = new Set(CONNECTOMICS_BACKFILL.map(point => point.id));
// Both narrowly asserted branch deltas compose before historical goldens.
// Pin the actual pre-edit scientific contract, independently of the rewritten prose.
function scientificFields(evidence) {
  return Object.fromEntries(Object.entries(evidence).map(([title, item]) => [title, {
    ...omit(item, ['summary', 'gapReason', 'plots', 'timeline']),
    // Source-scoped connection metadata is presentation only; its complete,
    // exact contract is asserted separately below, never rehashed into the data golden.
    plots: item.plots.map(item => ({ ...omit(item, ['scope', 'seriesNote', 'points', 'connections']), points: item.points.map(item => omit(item, ['note', 'exportNote', 'dateLabel'])) })),
    ...(item.timeline ? { timeline: { events: item.timeline.events.map(item => omit(item, ['note'])) } } : {}),
  }]));
}

test('curated copy preserves raw evidence bytes, coordinates, dates, units, source quotations and presentation identities', () => {
  assert.equal(digest(preAttributionBytes), 'cd4673696ac960651b2ffd01fe11f080e6d15ef60a700e0fff3ed7f88c6a1ecd');
  assert.deepEqual(beforeFafbAttribution(raw, true), preAttributionEvidence, 'Only the five approved attribution records and compact credits differ from the frozen original corpus');
  assert.equal(digest(JSON.stringify(scientificFields(beforeFafbAttribution(withoutConnectomicsBackfill(DRAFT_CHART_EVIDENCE))))), 'db2ed3e3470b3bd2291750ed7498e1e695d865a3a2bbc54fb103e9175a87e8bf');
  // Computed from 1c54bff's projection with only the approved cost plot omitted;
  // independently confirmed equal on 255e91d. Raw/archive hashes above stay fixed.
  assert.equal(digest(JSON.stringify(scientificFields(beforeFafbAttribution(withoutConnectomicsBackfill(unchangedMetricEvidence))))), '1cf5ae41d0dfb5d00dbe9f4593c79526712f51ea8441ef7f4f2c54cc197733de');
  assert.deepEqual(plots.map(item => [item.id, item.points.length]), [
    ['tissue-cm3', 8], ['largest-connectome-neurons', 10], ['largest-connectome-synapses', 4], ['acquisition-rates', 2],
    ['pathfinder-nerl', 1], ['connectomics-roboem-human-split-merge', 12], ['proofreading-effort', 2], ['neuralink-cumulative', 7],
    ['recording-hours', 15], ['paired-manual', 3], ['public-data-size', 6], ['flyvis-contrast', 2], ['neuroai-imagenet', 6], ['acquisition-economics', 10],
  ]);
  for (const item of plots) for (const observation of item.points) {
    if (backfillIds.has(observation.id)) continue; // Exact source date and version pinned by the backfill contract.
    if (observation.id === 'meta-ubm-pretraining-2026-12-09') {
      assert.equal(observation.dateLabel, '2026-12-09 · study disclosure');
      continue;
    }
    if (observation.id === 'cneuromod-fmri-decoder-subset-2026-12-10') {
      // The exact CNeuroMod addition is asserted before restoring the legacy golden.
      assert.equal(observation.dateLabel, '2026-12-10 · study disclosure');
      continue;
    }
    if (observation.id === 'braingate-t15-independent-use-2026-06-15') {
      // Every field is asserted by the additive fixture before the unchanged goldens above.
      assert.equal(observation.dateLabel, '2026-06-15 · publication');
      continue;
    }
    if (observation.id === 'exaspim2024') {
      assert.equal(item.id, 'acquisition-economics');
      assert.equal(observation.x, 2024);
      assert.equal(observation.y, 1e11);
      assert.equal(observation.qualifier, '≈');
      assert.match(observation.note, /author estimate.*Glaser.*2025/is);
      continue;
    }
    const archived = Object.values(raw).flatMap(e => e.plots).flatMap(p => p.points).find(p => p.id === observation.id);
    assert.deepEqual(observation.dateLabel.match(/\d{4}(?:-\d{2}){0,2}/g), archived.dateLabel.match(/\d{4}(?:-\d{2}){0,2}/g), `${observation.id}: display dates stay exact`);
  }
  assert.equal(charts.length, 13);
  const acquisition = plot('acquisition-economics');
  const archivedAcquisition = DRAFT_CHART_EVIDENCE['Connectomics imaging throughput over time'].plots.find(item => item.id === acquisition.id);
  assert.deepEqual(acquisition.points.filter(point => point.id !== 'exaspim2024').map(point => point.id), archivedAcquisition.points.map(point => point.id));
  for (const archived of archivedAcquisition.points) {
    const projected = acquisition.points.find(point => point.id === archived.id);
    assert.equal(projected.y, 1 / archived.y, `${archived.id}: exact reciprocal only`);
    // Group, marker and color distinguish the approved method families; all
    // remaining source fields, including quotations and dates, stay unchanged.
    const presentation = ['y', 'group', 'marker', 'color', 'dateLabel', 'exportAnnotation', 'note', 'exportNote'];
    assert.deepEqual(omit(projected, presentation), omit(archived, presentation), archived.id);
  }
  assert.equal(plots.reduce((sum, item) => sum + item.points.length, 0), 88);
  assert.deepEqual(METRIC_CHART_EVIDENCE['Demonstrated applications enabled by connectomics over time'].timeline.events.map(item => item.id), ['application-0', 'application-2']);
});

test('full pre-backfill evidence projections are unchanged outside the explicitly added points and chart copy', () => {
  // Captured from the running projections at 0f2045b, including exact notes and dates.
  // Restore only the separately asserted FAFB attribution delta from PR128;
  // never substitute raw archive notes for the original reader projection.
  assert.equal(digest(JSON.stringify(beforeFafbAttribution(withoutConnectomicsBackfill(DRAFT_CHART_EVIDENCE)))), 'c231dfa219a15927b66ddafe492b3975d2457c8dab1b76082b1e1091acda4731');
  assert.equal(digest(JSON.stringify(beforeFafbAttribution(beforeExaspimReferenceCorrection(withoutConnectomicsBackfill(METRIC_CHART_EVIDENCE))))), 'dfbfce299a553a3aff505b70522291a74668940297ebbd011c2ecc5e3d45ee43');
});

test('only the exact source-supported TUSZ releases and Neuralink checkpoints gain connection metadata', () => {
  const connections = evidence => Object.fromEntries(Object.values(evidence).flatMap(item => item.plots)
    .filter(item => Object.hasOwn(item, 'connections')).map(item => [item.id, item.connections]));
  assert.deepEqual(connections(DRAFT_CHART_EVIDENCE), {}, 'Archived source observations gain no presentation metadata');
  assert.deepEqual(connections(METRIC_CHART_EVIDENCE), {
    'neuralink-cumulative': [{ id: 'neuralink-recipients', label: 'Neuralink cumulative recipients', pointIds: [
      'neuralink-cumulative-2024-01-01', 'neuralink-cumulative-2024-07-01', 'neuralink-cumulative-2025-02-05',
      'neuralink-cumulative-2025-06-02', 'neuralink-cumulative-2026-01-28',
    ] }],
    'recording-hours': [{ id: 'tusz-releases', label: 'TUSZ releases (overlapping corpus snapshots)', pointIds: [
      'tusz-scalp-eeg-2017-04-17', 'tusz-scalp-eeg-2017-08-04', 'tusz-scalp-eeg-2018-04-15', 'tusz-scalp-eeg-2018-08-16',
      'tusz-scalp-eeg-2018-11-14', 'tusz-scalp-eeg-2019-07-22', 'tusz-scalp-eeg-2020-04-23', 'tusz-scalp-eeg-2020-05-09',
    ] }],
  });
});

test('unsupported and retired evidence remains archived verbatim and unrendered', () => {
  for (const [title, item] of Object.entries(raw)) {
    if (item.status === 'gap') assert.deepEqual(DRAFT_CHART_EVIDENCE[title], item);
    for (const archived of item.plots.filter(item => RETIRED_METRIC_PLOT_IDS.has(item.id))) {
      assert.deepEqual(DRAFT_CHART_EVIDENCE[title].plots.find(item => item.id === archived.id), archived);
      assert.equal(plots.some(item => item.id === archived.id), false);
    }
  }
});

test('all visible curated descriptions state the measure positively and impersonally', () => {
  const fields = [];
  for (const chart of charts) {
    const evidence = METRIC_CHART_EVIDENCE[chart.title];
    for (const key of ['definition', 'constraint', 'metricsNote']) if (chart[key]) fields.push([`${chart.title}.${key}`, chart[key]]);
    for (const key of ['summary', 'gapReason']) if (evidence[key]) fields.push([`${chart.title}.${key}`, evidence[key]]);
    for (const item of evidence.plots) {
      for (const key of ['scope', 'seriesNote']) if (item[key]) fields.push([`${item.id}.${key}`, item[key]]);
      for (const point of item.points) for (const key of ['note', 'exportNote', 'dateLabel']) if (point[key]) fields.push([`${point.id}.${key}`, point[key]]);
    }
    if (evidence.timeline) {
      fields.push(['timeline.scope', evidence.timeline.scope]);
      for (const event of evidence.timeline.events) fields.push([`${event.id}.note`, event.note]);
    }
  }
  for (const [name, text] of fields) {
    // Verbatim source quotations can retain first person and negative phrasing.
    const editorial = text.replace(/“[^”]*”/g, '');
    assert.doesNotMatch(editorial, /\b(?:we|our|not|neither|no)\b|do not|freshness rules|unwired|backfill|recommended principal|source audit|unresolved.*citation/i, name);
  }
  for (const chart of charts) assert.ok(METRIC_CHART_EVIDENCE[chart.title].summary.length <= 240, chart.title);
});

test('mapping descriptions retain specimen, completeness, release timing and contact-count scope', () => {
  assert.match(plot('tissue-cm3').scope, /sample bounds.*imaged.*neuropil/i);
  assert.match(point('bock-mouse-imaged-2011-01-01').note, /450 × 350 × 52.*0\.00819 mm³/);
  assert.match(point('h01-human-imaged-2021-06-01').note, /selected cells proofread.*1\.05-mm³.*same specimen/i);
  assert.match(point('flywire-fly-neuropil-2024-01-01').note, /FAFB/);
  assert.match(point('lee-reid-2016-neuronal-targets').note, /boundary-truncated.*450 × 450 × 50.*450 × 450 × 150/);
  assert.match(point('flywire-neurons').note, /44\.7%.*postsynapse attachment/i);
  assert.match(plot('largest-connectome-synapses').scope, /paired.*contacts.*automatically.*clefts/i);
  assert.match(point('microns-synapses').note, /35 and 65.*524.*186.*337/);
});

test('cost and throughput retain acquisition boundaries, estimates, resolution and prospective scope', () => {
  assert.match(plot('acquisition-rates').scope, /acquisition.*resolution.*lower bound/i);
  assert.match(point('fib-sem-2017').note, /100-day.*interruptions.*8×8×8 nm/);
  assert.match(point('autotem-2020').note, />70.*40 nm/);
  assert.match(plot('acquisition-economics').scope, /acquisition.*cost.*coverage.*unspecified/i);
  assert.match(plot('acquisition-economics').scope, /heterogeneous resolutions.*PEEM.*prospective/i);
  assert.match(plot('acquisition-economics').seriesNote, /Values reproduce the Approx\. Voxels\/\$ column in Table A1\. Figure 2/);
  assert.match(point('exllsm2019').note, /1,000,000,000/);
  assert.match(point('peem2024').note, /2024.*2025/);
  assert.match(point('peem2024').note, /8x8x30 nm.*prospective/);
  assert.match(point('bdtem2024').note, /0\.3 Gpixel\/s.*projection/);
  const doc = new JSDOM(renderToStaticMarkup(React.createElement(DraftChartPlot, { plot: plot('acquisition-economics') })));
  try {
    assert.match(doc.window.document.body.textContent, /Preparation.*labeling.*alignment.*reconstruction.*proofreading.*storage require additional budgets/i, 'The active source disclosure retains additional all-in cost boundaries');
  } finally { doc.window.close(); }
});

test('benchmark and effort descriptions keep fixed evaluations, test subsets and version-specific labor', () => {
  assert.match(plot('connectomics-roboem-human-split-merge').scope, /2024.*H01.*Si150L4.*SBEM/);
  assert.match(plot('connectomics-roboem-human-split-merge').seriesNote, /acquisition.*segmentation.*test axons.*correction/i);
  assert.match(point('roboem-2024-human-multisem-1').note, /A2:C2.*5.*1\.4 mm.*150 µm/);
  assert.match(plot('connectomics-roboem-human-split-merge').seriesNote, />2\.2 µm.*0\.5.*1.*≤2\.5 µm.*90%/);
  assert.match(point('pathfinder-nerl-2025').note, /nERL = ERL.*maximum ERL.*4,284 mm/);
  const effort = METRIC_CHART_EVIDENCE['Human proofreading burden over time'];
  assert.match(effort.summary, /1,433.*84,035.*1\.7%.*varying/);
  assert.match(effort.gapReason, /2,451.*3,740.*3,600.*versions/i);
  assert.match(plot('proofreading-effort').scope, /person-years.*completeness/i);
});

test('cohort and recording descriptions retain overlapping samples, source dates and duration definitions', () => {
  assert.match(point('braingate-documented-cohort-2023-01-13').note, /2004–December 2021.*2023.*overlap/i);
  assert.match(point('neuralink-cumulative-2026-01-28').note, /18 of the subsequent 20.*Jan 28.*Feb 2/);
  assert.match(point('paradromics-connect-one-2026-06-17').note, /disclosure.*surgery.*2025/i);
  assert.match(plot('recording-hours').scope, /release.*publication.*disclosure.*acquisition.*overlap/i);
  assert.match(point('neuralink-reported-hours-2026-10-01').note, /participant-specific.*session.*quality.*9,000/i);
  assert.match(point('tusz-scalp-eeg-2020-05-09').note, /held-out.*overlap/i);
  assert.match(point('ajile12-intracranial-2022-01-27').note, /500 Hz.*64 electrodes.*quality/i);
  assert.match(point('poyo-primate-training-2023-10-24').note, /seven.*158.*reused/i);
  assert.match(point('japaneeg-scalp-eeg-2026-05-31').note, /submission.*upload.*once/i);
});

test('paired datasets, storage footprints, model validation and application events retain comparison conditions', () => {
  assert.match(point('microns2025-manual').note, /37,364.*83%.*overlap/i);
  assert.match(point('malecns-jpeg-inventory-2026').note, /50,910,260,068,834.*27,594.*633-byte.*11 resolution.*44,428,865,656,516/);
  assert.match(plot('public-data-size').scope, /sample size, resolution, encoding and included products/);
  assert.match(plot('flyvis-contrast').scope, /32\/32.*100%.*30\/32.*93\.75%/);
  assert.match(METRIC_CHART_EVIDENCE['Simulation/emulation fidelity over time'].summary, /held-out.*contrast/i);
  assert.match(plot('neuroai-imagenet').scope, /224×224.*32-bit.*45 nm.*5.*1/);
  assert.match(METRIC_CHART_EVIDENCE['NeuroAI performance–cost frontier over time'].gapReason, /cross-sectional.*operation/i);
  assert.match(METRIC_CHART_EVIDENCE['Demonstrated applications enabled by connectomics over time'].timeline.scope, /publication.*first-use.*uncertain/i);
});

test('detail/source-table rendering consumes the concise projection and preserves exact source quotations', () => {
  for (const item of plots) {
    const dom = new JSDOM(renderToStaticMarkup(React.createElement(DraftChartPlot, { plot: item })));
    try {
      const doc = dom.window.document;
      assert.equal(doc.querySelector('.draft-plot-scope').textContent, item.scope, item.id);
      const rows = [...doc.querySelectorAll('tbody tr')];
      assert.equal(rows.length, item.points.length);
      rows.forEach((row, index) => {
        assert.equal(row.querySelector('blockquote').textContent, item.points[index].quote);
        assert.equal(row.querySelector('td:last-child > p')?.textContent, item.points[index].note);
      });
    } finally { dom.window.close(); }
  }
  const timeline = METRIC_CHART_EVIDENCE['Demonstrated applications enabled by connectomics over time'].timeline;
  const dom = new JSDOM(renderToStaticMarkup(React.createElement(DraftEventTimeline, { timeline })));
  try {
    assert.equal(dom.window.document.querySelector('.draft-plot-scope').textContent, timeline.scope);
    assert.deepEqual([...dom.window.document.querySelectorAll('[data-draft-event] > p:not(.draft-event-date)')].map(item => item.textContent), timeline.events.map(item => item.note));
  } finally { dom.window.close(); }
});

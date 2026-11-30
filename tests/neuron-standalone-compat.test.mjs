import test from 'node:test';
import assert from 'node:assert/strict';
import { neuronReferencesFromUrl, ALL_NEURON_REFERENCES } from '../src/lib/neuron-reference-url.ts';
import { graphNavigationHref, legacyGraphDestination } from '../src/lib/field-velocity/graph-navigation.ts';
import { chartShareUrl } from '../src/lib/chart-export.ts';
import React from 'react';
import { mount, click, settle } from './modal-helpers.mjs';
import { FieldVelocityGraphDetail } from '../src/components/field-velocity-graph.tsx';
import { fieldVelocityGraph } from '../src/data/field-velocity-links.ts';
globalThis.React = React;

const anchor = 'metric-panel-largest-connectome-neurons';
const slug = 'selected-published-connectomes-neuron-counts';
const page = `/field-velocity/${slug}`;
const base = 'https://atlas.example';

test('the grouped neuron switch survives canonical-page and legacy navigation without leaking to other charts', () => {
  for (const path of [page, '/field-velocity#' + slug, '/field-velocity#draft-panel-largest-connectome-neurons']) {
    const url = new URL(path, base);
    url.searchParams.set('neuronRefs', 'mouse');
    assert.equal(neuronReferencesFromUrl(url, anchor), ALL_NEURON_REFERENCES, path + ': same chart identity');
    const href = graphNavigationHref(anchor, url.href);
    assert.equal(new URL(href, base).searchParams.get('neuronRefs'), ALL_NEURON_REFERENCES);
    assert.equal(new URL(chartShareUrl(url.href, anchor)).searchParams.get('neuronRefs'), ALL_NEURON_REFERENCES);
    assert.equal(new URL(graphNavigationHref('metric-panel-public-data-size', url.href), base).searchParams.has('neuronRefs'), false);
  }
  assert.equal(legacyGraphDestination(`${base}/field-velocity?neuronRefs=human#${slug}`, ''), `${page}?neuronRefs=mouse%2Cmacaque%2Chuman`);
  assert.equal(neuronReferencesFromUrl(new URL(`${base}/field-velocity/selected-public-image-resource-footprints?neuronRefs=mouse#${slug}`), anchor), 'none', 'A stale hash cannot override another dedicated chart');
});


test('the dedicated neuron switch does not add a legacy hash and retains Back restoration', async () => {
  const cleanup = await mount(React.createElement(FieldVelocityGraphDetail, { entry: fieldVelocityGraph(slug) }), '', win => win.history.replaceState({ __NA: true, tree: ['retained'] }, '', page));
  try {
    const control = document.querySelector('[data-neuron-reference-toggle]');
    assert.equal(control.getAttribute('aria-checked'), 'false');
    await click(control);
    assert.equal(window.location.hash, '', 'Dedicated pages never become legacy popout URLs');
    assert.equal(window.location.pathname, page);
    assert.equal(window.location.search, '?neuronRefs=mouse%2Cmacaque%2Chuman');
    assert.equal(document.querySelectorAll('[data-anatomical-reference]').length, 3);
    assert.deepEqual(window.history.state.tree, ['retained']);
    await click(control);
    assert.equal(window.location.search, '');
    await React.act(async () => window.history.back());
    for (let n = 0; n < 20 && control.getAttribute('aria-checked') !== 'true'; n++) await settle();
    assert.equal(control.getAttribute('aria-checked'), 'true');
  } finally { await cleanup(); }
});

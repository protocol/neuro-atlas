import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import FieldVelocityPage from '../src/app/field-velocity/page.tsx';
import { mount, click } from './modal-helpers.mjs';

globalThis.React = React;
const Page = FieldVelocityPage.default ?? FieldVelocityPage;

test('Mapping Scale offers one external exploration tool outside chart evidence and follows group visibility', async () => {
  const cleanup = await mount(React.createElement(Page));
  try {
    const links = document.querySelectorAll('a[href="https://atlas.neuro2.ai/"]');
    assert.equal(links.length, 1, 'Show the approved related tool once');
    const link = links[0];
    const category = link.closest('[data-metrics-category]');
    assert.equal(category?.dataset.metricsCategory, 'Mapping Scale');
    assert.match(link.closest('.metric-related-tools')?.textContent, /^Related tools/);
    assert.match(link.textContent, /Multimodal Brain Map — explore brain anatomy, activity, and connectivity in 3D/);
    assert.match(link.textContent, /external/);
    assert.match(link.textContent, /opens in a new tab/);
    assert.equal(link.target, '_blank');
    assert.ok(link.relList.contains('noopener'));
    assert.ok(link.relList.contains('noreferrer'));
    assert.equal(link.closest('[data-metric-rail], article, nav'), null, 'A related tool is not a chart, data source, or navigation item');
    assert.equal(link.closest('[hidden]'), null);
    const chartCount = category.querySelectorAll('[data-metric-rail] article').length;
    assert.equal(category.querySelector('.metric-category-count').textContent, `${chartCount} charts`);
    const toggle = category.querySelector('[data-metric-toggle]');
    await click(toggle);
    assert.ok(link.closest('[hidden]'), 'Collapsing Mapping Scale also hides its related tool');
    await click(toggle);
    assert.equal(link.closest('[hidden]'), null);
    assert.equal(document.querySelectorAll('a[href="https://atlas.neuro2.ai/"]').length, 1);
  } finally { await cleanup(); }
});

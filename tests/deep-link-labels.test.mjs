import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import FieldVelocityPage from '../src/app/field-velocity/page.tsx';
import { DraftChartShare } from '../src/components/draft-chart-share.tsx';
import { GoogleTrends } from '../src/components/google-trends.tsx';
import { FieldVelocityRoutes } from '../src/components/field-velocity-routes.tsx';
import { chartCopiedUrl } from '../src/lib/chart-export.ts';
import { atlasBasePath } from '../src/lib/atlas-path.ts';
import { mount, click } from './modal-helpers.mjs';
globalThis.React = React;
const Page = FieldVelocityPage.default ?? FieldVelocityPage;
const overview = `${atlasBasePath}/field-velocity`;

test('every actual Explore chart names its separate URL action Copy deep link', async () => {
  const cleanup = await mount(React.createElement(Page));
  try {
    const buttons = [...document.querySelectorAll('[data-copy-draft-link], .gt-card .pc-share button:not([data-copy-chart]):not([data-download-chart])')];
    assert.equal(buttons.length, 25, 'One deep-link action per published chart, across all preview families');
    assert.ok(buttons.every(button => button.textContent === 'Copy deep link'), 'Readers see the destination type in every chart copy action');
    assert.ok(buttons.every(button => button.getAttribute('aria-label')?.startsWith('Copy deep link to ')), 'Accessible names match the visible promise');
    assert.equal([...document.querySelectorAll('button')].filter(button => button.textContent === 'Copy link').length, 0);
  } finally { await cleanup(); }
});

for (const denied of [false, true]) test(`deep-link ${denied ? 'fallback' : 'success'} names and preserves the exact selected dedicated URL without navigating`, async () => {
  const slug = 'bci-information-transfer-over-time';
  let copied;
  const cleanup = await mount(React.createElement(DraftChartShare, { anchor: 'metric-panel-bci-bitrate', label: 'BCI communication rates over time' }), '', win => {
    win.history.replaceState({}, '', `${overview}?chartHidden=${slug}:speech&chartModel=${slug}:fit#${slug}`);
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: win.navigator });
    Object.defineProperty(win.navigator, 'clipboard', { configurable: true, value: { writeText: async value => { copied = value; if (denied) throw new Error('Denied'); } } });
  });
  try {
    const sender = window.location.href;
    const button = document.querySelector('[data-copy-draft-link]');
    assert.equal(button.textContent, 'Copy deep link');
    await click(button);
    assert.equal(copied, chartCopiedUrl(sender, 'metric-panel-bci-bitrate'));
    assert.equal(window.location.href, sender);
    assert.match(new URL(copied).pathname, new RegExp('/field-velocity/' + slug + '$'));
    assert.equal(new URL(copied).searchParams.get('chartHidden'), `${slug}:speech`);
    assert.equal(new URL(copied).searchParams.get('utm_medium'), 'share');
    if (denied) {
      const fallback = document.querySelector('.chart-link-fallback input');
      assert.equal(fallback.value, copied);
      assert.equal(fallback.getAttribute('aria-label'), 'Deep link for BCI communication rates over time');
      assert.equal(document.querySelector('.chart-link-fallback a').textContent, 'Open deep page');
      assert.match(document.querySelector('[role=status]').textContent, /deep link/);
    } else assert.equal(document.querySelector('[role=status]').textContent, 'Deep link copied');
  } finally { await cleanup(); }
});

test('Trends uses the same deep-link label and clipboard feedback without changing its selected query', async () => {
  let copied;
  const slug = 'neurotech-search-terms';
  const cleanup = await mount(React.createElement(FieldVelocityRoutes, null, React.createElement(GoogleTrends, { flat: true, selection: ['neurotech'] })), '', win => {
    win.history.replaceState({}, '', `${overview}?chartHidden=${slug}:bci#${slug}`);
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: win.navigator });
    Object.defineProperty(win.navigator, 'clipboard', { configurable: true, value: { writeText: async value => { copied = value; } } });
  });
  try {
    const share = document.querySelector('dialog[open] [data-chart-actions]');
    const button = share.querySelector('button[aria-label^="Copy deep link to "]');
    assert.ok(button, 'Trends modal uses the same named action as other chart families');
    await click(button);
    assert.equal(copied, chartCopiedUrl(window.location.href, 'google-trends-neurotech'));
    assert.equal(share.querySelector('[role=status]').textContent, 'Deep link copied');
  } finally { await cleanup(); }
});

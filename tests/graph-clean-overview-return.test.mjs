import assert from 'node:assert/strict';
import test from 'node:test';
import React, { act } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import { atlasPath } from '../src/lib/atlas-path.ts';
import { GraphBackLink } from '../src/components/graph-back-link.tsx';
import { captureOverviewDeparture, graphOrigin, readOverviewReturn } from '../src/lib/field-velocity/overview-return.ts';
import { mount } from './modal-helpers.mjs';

globalThis.React = React;
const overview = atlasPath('/field-velocity');
const graph = atlasPath('/field-velocity/bci-information-transfer-over-time');
const fallback = `${overview}#metric-category-1`;
const node = () => React.createElement(GraphBackLink, { fallback });
const leaveSelectedOverview = (win, anchor) => {
  const href = `${overview}?utm_campaign=one&utm_campaign=two&review=1&chartHidden=bci-information-transfer-over-time:speech#${anchor}`;
  win.history.replaceState({ keep: 'native overview' }, '', href);
  win.document.body.insertAdjacentHTML('beforeend', '<input id="metrics-search" value="BCI"><section data-metrics-category="Capability" data-metric-state="collapsed"></section><div id="metric-category-0-charts" data-metric-rail></div>');
  win.document.querySelector('[data-metric-rail]').scrollLeft = 193;
  captureOverviewDeparture(win, graph, 'draft-panel-bci-bitrate');
  const snapshot = win.history.state.atlasOverviewReturn;
  win.history.pushState({ keep: 'deep chart' }, '', graph);
  return snapshot;
};

test('explicit Field velocity href never selects the origin popout, including canonical and retained alias fragments', async () => {
  for (const anchor of ['draft-panel-bci-bitrate', 'metric-panel-bci-bitrate', 'bci-information-transfer-over-time', 'idea_vintage']) {
    let original;
    const cleanup = await mount(node(), '', win => { original = leaveSelectedOverview(win, anchor); });
    try {
      const link = document.querySelector('[data-graph-back]');
      const destination = new URL(link.href);
      assert.equal(destination.pathname, overview);
      assert.equal(destination.hash, '', `${anchor}: explicit overview link must not reopen a selected chart`);
      assert.deepEqual(destination.searchParams.getAll('utm_campaign'), ['one', 'two']);
      assert.equal(destination.searchParams.get('review'), '1');
      assert.equal(destination.searchParams.get('chartHidden'), 'bci-information-transfer-over-time:speech', 'Only this navigation intent clears selection; existing chart state tokens are not globally stripped');
      assert.deepEqual(graphOrigin(window), original, 'Computing the explicit href must not mutate the selected native Back snapshot');
    } finally { await cleanup(); }
  }
});

test('direct deep entry has a safe no-JS and hydrated overview fallback without a selected chart', async () => {
  const dom = new JSDOM(renderToStaticMarkup(node()));
  try {
    const href = new URL(dom.window.document.querySelector('[data-graph-back]').getAttribute('href'), 'https://atlas.example');
    assert.equal(href.pathname, overview);
    assert.equal(href.hash, '#metric-category-1', 'A category anchor is not a selected chart and remains a safe fallback');
  } finally { dom.window.close(); }
  const cleanup = await mount(node(), '', win => win.history.replaceState({}, '', `${graph}?chartModel=bci-information-transfer-over-time:fit`));
  try {
    assert.equal(document.querySelector('[data-graph-back]').getAttribute('href'), fallback);
    assert.equal(window.sessionStorage.getItem('atlasGraphReturnTicket'), null);
  } finally { await cleanup(); }
});

test('an ordinary explicit return tickets the unselected overview context while native Back retains the original selected entry', { timeout: 5000 }, async () => {
  let original;
  const cleanup = await mount(node(), '', win => { original = leaveSelectedOverview(win, 'draft-panel-bci-bitrate'); });
  try {
    const link = document.querySelector('[data-graph-back]');
    link.addEventListener('click', event => event.preventDefault());
    await act(async () => link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true })));
    assert.equal(window.sessionStorage.getItem('atlasGraphReturnTicket'), null, 'Modified activation uses the clean href without creating a restoration ticket');
    await act(async () => link.click());
    const ticket = JSON.parse(window.sessionStorage.getItem('atlasGraphReturnTicket'));
    const href = link.getAttribute('href');
    assert.equal(ticket.href, href, 'The return ticket must match the clean actual destination, not the old selected hash');
    assert.deepEqual(ticket.snapshot, { ...original, href }, 'Search, collapsed groups, rails, scroll and source card are still restored');
    assert.deepEqual(graphOrigin(window), original);
    window.history.pushState({}, '', href);
    assert.deepEqual(readOverviewReturn(window), { ...original, href });
    assert.equal(window.sessionStorage.getItem('atlasGraphReturnTicket'), null, 'The matching ticket is single-use');
    await act(async () => new Promise(resolve => {
      window.addEventListener('popstate', resolve, { once: true });
      window.history.go(-2);
    }));
    assert.equal(window.location.pathname + window.location.search + window.location.hash, original.href, 'Browser Back remains a selected-location return');
    assert.deepEqual(readOverviewReturn(window), original, 'The original overview entry and context are not rewritten by the explicit-link intent');
    assert.equal(window.history.state.keep, 'native overview');
  } finally { await cleanup(); }
});

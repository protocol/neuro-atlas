import test from 'node:test';
import assert from 'node:assert/strict';
import React, { act } from 'react';
import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime.js';
import * as pageModule from '../src/app/field-velocity/[slug]/page.tsx';
import * as layoutModule from '../src/app/field-velocity/layout.tsx';
import { currentGraphExport, subscribeGraphExport } from '../src/lib/chart-export-api.ts';
import { atlasPath } from '../src/lib/atlas-path.ts';
import { mount, click } from './modal-helpers.mjs';
globalThis.React = React;
const GraphPage = pageModule.default?.default ?? pageModule.default;
const Layout = layoutModule.default?.default ?? layoutModule.default;
const slug = 'bci-information-transfer-over-time';
async function mounted() {
  return mount(React.createElement(AppRouterContext.Provider, { value: {} }, React.createElement(Layout, null, await GraphPage({ params: Promise.resolve({ slug }) }))), '', win => {
    win.history.replaceState({}, '', atlasPath(`/field-velocity/${slug}`) + '?recordingView=optical&chartModel=' + slug + ':sensory&token=private&utm_campaign=old');
  });
}

test('related recording copy and actual PNG request use the same default view as their native deep-page link', async () => {
  const cleanup = await mounted();
  const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const originalItem = globalThis.ClipboardItem;
  const originalImage = globalThis.Image;
  let copied;const requests=[];const imageTypes=[];
  const unsubscribe = subscribeGraphExport(() => { const r=currentGraphExport();if(r)requests.push({slug:r.entry.slug,url:r.url}); });
  // Read the actual deferred PNG request boundary without rasterizing a browser image in JSDOM.
  globalThis.ClipboardItem = class { constructor(data) {imageTypes.push(Object.keys(data));Object.values(data).forEach(p=>Promise.resolve(p).catch(()=>{}));} };
  globalThis.Image = class { set src(_url) {} };
  Object.defineProperty(globalThis, 'navigator', { configurable:true, value:{clipboard:{writeText:async v=>{copied=v;},write:async()=>{}}} });
  try {
    const card = document.querySelector('.graph-related [data-performance-card="simultaneously-recorded-neurons"]');
    assert.ok(card);
    const href = new URL(card.querySelector('a[data-graph-link]').href);
    assert.equal(href.searchParams.get('recordingView'),null);
    await click(card.querySelector('[data-copy-draft-link]'));
    const shared = new URL(copied);
    assert.equal(shared.pathname,href.pathname);
    assert.equal(shared.searchParams.get('recordingView'),null,'Peer sharing must agree with the displayed/default native destination');
    assert.equal(shared.searchParams.get('utm_campaign'),'chart_share');
    assert.equal(shared.searchParams.has('token'),false);
    await click(card.querySelector('[data-copy-card-png]'));
    for(let i=0;i<100 && (!requests.length || currentGraphExport());i++)await act(async()=>{await new Promise(r=>setTimeout(r,10));});
    assert.equal(requests.length,1,'The actual Copy PNG handler requests the intended peer once');
    assert.equal(requests[0].slug,'simultaneous-neural-recordings');
    assert.equal(new URL(requests[0].url).searchParams.get('recordingView'),null,'Peer PNG request cannot inherit another chart’s recording view');
    assert.deepEqual(imageTypes,[['image/png']]);
    assert.equal(currentGraphExport(),null);
    assert.deepEqual(window.neuroAtlas.charts().filter(c=>c.open).map(c=>c.anchor),[slug]);
    assert.equal(new URL(window.location.href).searchParams.get('recordingView'),'optical','Do not rewrite the actual source page while sanitizing peer actions');
  } finally {
    unsubscribe();if(originalNavigator)Object.defineProperty(globalThis,'navigator',originalNavigator);else delete globalThis.navigator;
    globalThis.ClipboardItem=originalItem;globalThis.Image=originalImage;
    await cleanup();
  }
});


test('keyboard focus reveals an offscreen peer through local rail scrolling', async () => {
  const cleanup = await mounted();
  try {
    const rail = document.querySelector('.graph-related [data-metric-rail]');
    const link = [...rail.querySelectorAll('a[data-graph-link]')].at(-1);
    const tile = link.closest('article');
    Object.defineProperty(rail, 'clientWidth', { configurable:true,value:300 });
    Object.defineProperty(rail, 'clientLeft', { configurable:true,value:0 });
    rail.getBoundingClientRect = () => ({left:40,right:340,width:300});
    tile.getBoundingClientRect = () => ({left:310,right:565,width:255});
    rail.scrollLeft=0;
    await act(async()=>link.dispatchEvent(new window.FocusEvent('focusin',{bubbles:true})));
    assert.equal(rail.scrollLeft,565-(40+300),'The focused peer must be fully exposed inside the rail');
    assert.equal(window.scrollY,0,'Local focus reveal never scrolls the primary document');
  } finally { await cleanup(); }
});


test('peer actions use the real browser origin even before a route-context value is available', async () => {
  const { GraphRelatedCarousel } = await import('../src/components/graph-related-carousel.tsx');
  const { fieldVelocityGraph } = await import('../src/data/field-velocity-links.ts');
  const cleanup = await mount(React.createElement(GraphRelatedCarousel,{entry:fieldVelocityGraph(slug)}),'',win=>win.history.replaceState({},'',atlasPath(`/field-velocity/${slug}`)+'?recordingView=optical'));
  const previous=Object.getOwnPropertyDescriptor(globalThis,'navigator');let copied;
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{clipboard:{writeText:async v=>{copied=v;}}}});
  try {
    const card=document.querySelector('.graph-related [data-performance-card="simultaneously-recorded-neurons"]');
    await click(card.querySelector('[data-copy-draft-link]'));
    assert.equal(new URL(copied).origin,new URL(window.location.href).origin,'SSR-only reserved origins must never enter a copied deep link');
    assert.equal(new URL(copied).searchParams.get('recordingView'),null);
  } finally {if(previous)Object.defineProperty(globalThis,'navigator',previous);else delete globalThis.navigator;await cleanup();}
});

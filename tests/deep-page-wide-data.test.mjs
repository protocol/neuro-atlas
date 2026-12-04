import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import React, { act } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import { FieldVelocityGraphDetail } from '../src/components/field-velocity-graph.tsx';
import { fieldVelocityGraph } from '../src/data/field-velocity-links.ts';
import { PublicationSourceContext } from '../src/components/publication-source-provider.tsx';
import { RECORDING_VIEWS } from '../src/data/recording-evidence.ts';
import { mount, click, settle } from './modal-helpers.mjs';

globalThis.React = React;
const detail = slug => React.createElement(FieldVelocityGraphDetail, {
  entry: fieldVelocityGraph(slug), pageHeading: React.createElement('h1', null, fieldVelocityGraph(slug).title),
});

test('dedicated Data starts closed immediately below the chart within its column, before the inspector in reading order', async () => {
  const mod = await import('../src/app/field-velocity/[slug]/page.tsx');
  const Page = mod.default?.default ?? mod.default;
  const cleanup = await mount(await Page({ params: Promise.resolve({ slug: 'latency-compression' }) }));
  try {
    const layout = document.querySelector('[data-deep-layout]');
    const main = layout.querySelector('[data-graph-main]');
    const rail = layout.querySelector('[data-graph-inspector]');
    const data = layout.querySelector('details[data-graph-data]');
    assert.ok(data, 'A native Data disclosure exists outside the supporting rail');
    assert.ok(data.parentElement === main, 'Data must follow the chart in the chart column, not the bottom of the taller track');
    assert.ok(main.lastElementChild === data, 'Data follows the chart and its controls');
    assert.equal(rail.parentElement.previousElementSibling, main);
    assert.ok(data.compareDocumentPosition(rail) & window.Node.DOCUMENT_POSITION_FOLLOWING, 'Stacked layouts read chart → Data → Sources/Method');
    assert.ok(data.compareDocumentPosition(document.querySelector('.graph-related')) & window.Node.DOCUMENT_POSITION_FOLLOWING);
    assert.equal(data.open, false);
    assert.equal(data.hidden, false);
    assert.equal(data.querySelector(':scope > summary').textContent.trim(), 'Data');
    assert.deepEqual([...rail.querySelectorAll('[role="tab"]')].map(tab => tab.textContent), ['Sources', 'Method']);
    assert.equal(rail.querySelector('table'), null, 'Tables no longer live in the narrow rail');
    const table = data.querySelector('[data-graph-data-content] table');
    assert.ok(table, 'The actual family table routes into the new row');
    assert.equal(table.querySelectorAll('[data-latency-pair]').length, 5);
    const styles = new JSDOM(`<style>${readFileSync('src/app/field-velocity/graph-page.css', 'utf8')}</style><details class="graph-data"><div class="mx-data"></div></details>`);
    try {
      const style = styles.window.getComputedStyle(styles.window.document.querySelector('.graph-data'));
      assert.equal(style.gridColumn, '', 'The disclosure inherits the chart column, not a grid-spanning row');
      assert.equal(Number.parseFloat(style.minWidth), 0, 'The row can shrink without document overflow');
    } finally { styles.window.close(); }
    await click(rail.querySelector('[aria-label="Hide sources panel"]'));
    assert.equal(rail.hidden, true);
    assert.equal(data.hidden, false, 'Hiding Sources does not hide Data');
    await click(data.querySelector(':scope > summary'));
    assert.equal(data.open, true, 'The native summary opens Data without custom JavaScript');
    assert.ok(data.querySelector('table') === table, 'Disclosure and sidebar toggles retain the real table node');
    await click(document.querySelector('[data-inspector-reopen]'));
    assert.equal(data.open, true);
    assert.ok(data.querySelector('table') === table);
  } finally { await cleanup(); }
});

test('real family data bodies need no second disclosure; tables, events, headings, downloads and nested provenance remain owned by their producers', async () => {
  const slugs = [
    'latency-compression', 'bci-information-transfer-over-time', 'selected-application-events',
    'citation-latency', 'implanted-bci-participants-over-time', 'simultaneous-neural-recordings',
    'neurotech-papers-per-year', 'neurotech-search-terms',
  ];
  const tables = node => [...node.querySelectorAll('table')].map(table => table.textContent);
  for (const slug of slugs) {
    const original = new JSDOM(renderToStaticMarkup(React.createElement(FieldVelocityGraphDetail, { entry: fieldVelocityGraph(slug) })));
    const cleanup = await mount(detail(slug), '', win => win.history.replaceState({}, '', `/field-velocity/${slug}`));
    try {
      const data = document.querySelector('[data-graph-data]');
      const content = data.querySelector('[data-graph-data-content]');
      assert.equal(content.querySelectorAll(':scope > details').length, 0, `${slug}: one Data opening action, no nested family entry gate`);
      assert.deepEqual(tables(data), tables(original.window.document), `${slug}: every original source value and column survives`);
      const originalEvents = [...original.window.document.querySelectorAll('[data-draft-event]')].map(event => event.textContent);
      assert.deepEqual([...data.querySelectorAll('[data-draft-event]')].map(event => event.textContent), originalEvents);
      const summaries = [...original.window.document.querySelectorAll(':is(.mx-table, .draft-plot-data, .pc-provenance, .gt-values) > summary')].map(summary => summary.textContent);
      for (const summary of summaries) assert.ok(content.textContent.includes(summary), `${slug}: original family context is not discarded`);
      for (const link of original.window.document.querySelectorAll(':is(.mx-table, .draft-plot-data, .pc-provenance, .gt-values) a[download][href]')) {
        assert.ok([...data.querySelectorAll('a[download]')].some(actual => actual.getAttribute('download') === link.getAttribute('download') && actual.getAttribute('href') === link.getAttribute('href')), `${slug}: original data download preserved`);
      }
      if (slug === 'simultaneous-neural-recordings') {
        const history = content.querySelector('[data-recording-history]');
        assert.ok(history, 'The second real recording data body is retained');
        assert.ok(history.querySelector('details.pc-provenance'), 'Only the immediate redundant family gate is removed, not meaningful nested provenance');
      }
      assert.equal(data.open, false, `${slug}: providers do not auto-open Data`);
    } finally { await cleanup(); original.window.close(); }
  }
});

test('Trends source values retain a keyboard-reachable horizontal scroller under the one Data disclosure', async () => {
  const cleanup = await mount(detail('neurotech-search-terms'));
  try {
    const data = document.querySelector('[data-graph-data]');
    await click(data.querySelector(':scope > summary'));
    const scroll = data.querySelector('.pc-table-scroll');
    assert.equal(scroll.getAttribute('tabindex'), '0', 'Removing the family disclosure must not remove its keyboard scroll affordance');
    scroll.focus();
    assert.ok(document.activeElement === scroll);
    assert.ok(scroll.querySelector('[data-trends-row]'));
  } finally { await cleanup(); }
});

test('no-JS fallback keeps actual family disclosures usable inline and does not present an empty Data action', () => {
  const dom = new JSDOM(renderToStaticMarkup(detail('latency-compression')));
  try {
    const doc = dom.window.document;
    assert.equal(doc.querySelector('[data-graph-data]').hidden, true, 'The portal target is not a misleading empty no-JS disclosure');
    const fallback = doc.querySelector('[data-graph-main] details.mx-table');
    assert.ok(fallback, 'The original source table retains its native inline fallback before targets mount');
    assert.equal(fallback.open, false);
    assert.equal(fallback.querySelectorAll('[data-latency-pair]').length, 5);
    fallback.querySelector('summary').click();
    assert.equal(fallback.open, true, 'No JavaScript is required to read the fallback evidence');
  } finally { dom.window.close(); }
});

test('an open Data disclosure follows the real selected recording view and its source downloads without resetting', async () => {
  const cleanup = await mount(detail('simultaneous-neural-recordings'), '', win => win.history.replaceState({}, '', '/field-velocity/simultaneous-neural-recordings'));
  try {
    const data = document.querySelector('[data-graph-data]');
    await click(data.querySelector(':scope > summary'));
    const selector = document.querySelector('[data-recording-view-select]');
    await act(async () => { selector.value = 'optical'; selector.dispatchEvent(new Event('change', { bubbles: true })); });
    assert.ok(document.querySelector('[data-graph-data]') === data);
    assert.equal(data.open, true);
    const view = RECORDING_VIEWS.find(view => view.id === 'optical');
    assert.equal(data.querySelectorAll('.mx-table [data-source-observation]').length, view.points.length);
    const exported = JSON.parse(decodeURIComponent(data.querySelector('[data-recording-source-json]').getAttribute('href').split(',')[1]));
    assert.deepEqual(exported.view, view, 'The relocated download still comes from the selected producer view');
    assert.equal(data.querySelector('[data-recording-source-csv]').getAttribute('download'), 'neuro-atlas-recording-optical.csv');
    assert.ok(data.querySelector('[data-recording-history]'), 'Changing view does not discard the independent inherited history body');
  } finally { await cleanup(); }
});

test('live publication-provider replacement updates the existing wide source table and bound download while Data and the hidden rail retain state', async () => {
  const bundled = JSON.parse(readFileSync('src/data/publications/publication-charts.snapshot.json', 'utf8'));
  // Test-only provider transition, not a change to any scientific source file.
  const next = structuredClone(bundled);
  next.source.sourceHash = 'e'.repeat(64);
  next.tables.nt_yearly.rows[0][2] += 1;
  let replace;
  function Harness() {
    const [snapshot, setSnapshot] = React.useState(bundled);
    replace = setSnapshot;
    return React.createElement(PublicationSourceContext.Provider, { value: snapshot }, detail('neurotech-papers-per-year'));
  }
  const cleanup = await mount(React.createElement(Harness));
  try {
    await settle();
    const data = document.querySelector('[data-graph-data]');
    const source = () => JSON.parse(decodeURIComponent(data.querySelector('a[download$="-source.json"]').getAttribute('href').split(',')[1]));
    assert.deepEqual(source().tables.nt_yearly, bundled.tables.nt_yearly);
    await click(data.querySelector(':scope > summary'));
    await click(document.querySelector('[aria-label="Hide sources panel"]'));
    await act(async () => replace(next));
    await settle();
    assert.ok(document.querySelector('[data-graph-data]') === data);
    assert.equal(data.open, true);
    assert.equal(document.querySelector('[data-graph-inspector]').hidden, true);
    assert.deepEqual(source().tables.nt_yearly, next.tables.nt_yearly);
    assert.equal(source().source.sourceHash, next.source.sourceHash);
    assert.ok(data.textContent.includes(next.source.sourceHash));
    assert.equal(data.querySelector('tbody tr').textContent, next.tables.nt_yearly.rows[0].map(cell => cell === null ? '—' : String(cell)).join(''));
  } finally { await cleanup(); }
});

test('the sticky inspector remains in a separate track while Data stays in the chart track', async () => {
  const cleanup = await mount(detail('latency-compression'));
  try {
    const rail = document.querySelector('[data-graph-inspector]');
    const column = rail.parentElement;
    assert.ok(column.hasAttribute('data-graph-inspector-column'), 'Sticky evidence is contained by its own track');
    const main = column.previousElementSibling;
    assert.ok(main.hasAttribute('data-graph-main'));
    assert.ok(main.lastElementChild.hasAttribute('data-graph-data'));
    await click(rail.querySelector('[aria-label="Hide sources panel"]'));
    assert.equal(column.hidden, true, 'The empty containing column must release the hidden rail track');
    await click(document.querySelector('[data-inspector-reopen]'));
    assert.equal(column.hidden, false);
    const css = readFileSync('src/app/field-velocity/graph-page.css', 'utf8');
    const dom = new JSDOM(`<style>${css}</style><div class="graph-deep-layout"><div class="graph-chart-column"><details class="graph-data"><summary>Data</summary></details></div><div class="graph-inspector-column"><aside class="graph-inspector"></aside></div></div>`);
    try {
      assert.equal(dom.window.getComputedStyle(dom.window.document.querySelector('.graph-inspector-column')).alignSelf, 'stretch');
      assert.equal(dom.window.getComputedStyle(dom.window.document.querySelector('.graph-inspector')).position, 'sticky', 'Chart support stays sticky within its own track');
    } finally { dom.window.close(); }
  } finally { await cleanup(); }
});

test('source-caption headings render once in a single wide Data frame', async () => {
  for (const slug of ['latency-compression', 'citation-latency', 'implanted-bci-participants-over-time', 'simultaneous-neural-recordings']) {
    const cleanup = await mount(detail(slug));
    try {
      const data = document.querySelector('[data-graph-data]');
      const captions = [...data.querySelectorAll('table caption')];
      assert.ok(captions.length, `${slug}: preserve source-owned accessible table captions`);
      for (const caption of captions) {
        const matchingHeadings = [...data.querySelectorAll('.graph-data-heading, table caption')].filter(node => node.textContent.trim() === caption.textContent.trim());
        assert.equal(matchingHeadings.length, 1, `${slug}: a former disclosure summary must not repeat its table caption`);
      }
      if (slug === 'latency-compression') {
        assert.equal(data.querySelectorAll('table').length, 1);
        assert.equal(data.querySelectorAll('[data-latency-pair]').length, 5);
      }
    } finally { await cleanup(); }
  }
  const css = readFileSync('src/app/field-velocity/graph-page.css', 'utf8');
  const dom = new JSDOM(`<style>.pc-table-scroll { border: 1px solid #ccc; border-radius: 12px; } ${css}</style><details class="graph-data"><div class="pc-table-scroll"></div></details>`);
  try {
    const style = dom.window.getComputedStyle(dom.window.document.querySelector('.pc-table-scroll'));
    assert.equal(Number.parseFloat(style.borderTopWidth), 0, 'The Data section owns the single outer frame');
    assert.equal(Number.parseFloat(style.borderRadius), 0);
  } finally { dom.window.close(); }
});

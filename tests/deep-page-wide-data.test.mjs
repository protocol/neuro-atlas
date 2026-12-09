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
import { chartCopiedUrl, chartShareUrl } from '../src/lib/chart-export.ts';
import { graphNavigationHref, legacyGraphDestination } from '../src/lib/field-velocity/graph-navigation.ts';
import { updateDedicatedChartViewUrl } from '../src/lib/standalone-chart-state.ts';
import { mount, click, settle } from './modal-helpers.mjs';

globalThis.React = React;
const detail = slug => React.createElement(FieldVelocityGraphDetail, {
  entry: fieldVelocityGraph(slug), pageHeading: React.createElement('h1', null, fieldVelocityGraph(slug).title),
});

test('side-by-side chart layout does not repeat the chart name in Sources & context', () => {
  const css = readFileSync('src/app/field-velocity/graph-page.css', 'utf8');
  const dom = new JSDOM(`<style>${css}</style>${renderToStaticMarkup(detail('citation-latency'))}`);
  try {
    const panel = dom.window.document.querySelector('[aria-label="Sources & context"]');
    assert.equal(panel.querySelector('h2').textContent, 'Sources & context');
    assert.equal(dom.window.getComputedStyle(panel.querySelector('.graph-inspector-kicker')).display, 'none');
    assert.deepEqual([...panel.querySelectorAll('[role="tab"]')].map(tab => tab.textContent), ['Sources', 'Method']);
  } finally { dom.window.close(); }
});

test('Latency compression introduces the interval once in the dedicated page header', async () => {
  const mod = await import('../src/app/field-velocity/[slug]/page.tsx');
  const Page = mod.default?.default ?? mod.default;
  const css = readFileSync('src/app/field-velocity/graph-page.css', 'utf8');
  const html = renderToStaticMarkup(await Page({ params: Promise.resolve({ slug: 'latency-compression' }) }));
  const dom = new JSDOM(`<style>${css}</style>${html}`);
  try {
    const { document } = dom.window;
    const main = document.querySelector('[data-graph-main]');
    assert.equal(main.querySelector('header h1').textContent, 'Latency compression');
    assert.equal(main.querySelector('header p').textContent,
      'Time from selected public preclinical reports or demos to documented human implants or temporary placements.');
    assert.equal(dom.window.getComputedStyle(main.querySelector('[data-latency-identity]')).display, 'none', 'Do not reintroduce the metric above the plot');
    assert.equal(main.querySelectorAll('[data-source-stage]').length, 10, 'Keep both source links for each pair in the SSR fallback');
  } finally { dom.window.close(); }
});

test('dedicated Data replaces the chart in its column and keeps keyboard focus with the active view', async () => {
  const mod = await import('../src/app/field-velocity/[slug]/page.tsx');
  const Page = mod.default?.default ?? mod.default;
  const cleanup = await mount(await Page({ params: Promise.resolve({ slug: 'latency-compression' }) }), '', win => {
    win.history.replaceState({ marker: 42 }, '', '/field-velocity/latency-compression?tag=a&tag=b&q=a%20b&flag#section');
  });
  try {
    const layout = document.querySelector('[data-deep-layout]');
    const main = layout.querySelector('[data-graph-main]');
    const rail = layout.querySelector('[data-graph-inspector]');
    const data = layout.querySelector('[data-graph-data]');
    const chart = layout.querySelector('[data-graph-chart]');
    const tabs = [...main.querySelectorAll('[data-graph-view-tab]')];
    assert.ok(data.parentElement === main && chart.parentElement === main, 'The two views use the same chart column');
    assert.equal(rail.parentElement.previousElementSibling, main);
    assert.ok(data.compareDocumentPosition(rail) & window.Node.DOCUMENT_POSITION_FOLLOWING, 'Active main view precedes Sources/Method');
    assert.ok(data.compareDocumentPosition(document.querySelector('.graph-related')) & window.Node.DOCUMENT_POSITION_FOLLOWING);
    assert.equal(data.hidden, true);
    assert.equal(chart.hidden, false);
    assert.deepEqual(tabs.map(tab => tab.getAttribute('aria-controls')), [chart.id, data.id]);
    assert.deepEqual(tabs.map(tab => tab.getAttribute('aria-selected')), ['true', 'false']);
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
    const oldUrl = window.location.href;
    tabs[0].focus();
    await act(async () => tabs[0].dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })));
    assert.ok(document.activeElement === tabs[1]);
    assert.deepEqual(tabs.map(tab => tab.tabIndex), [-1, 0]);
    assert.equal(chart.hidden, true);
    assert.equal(data.hidden, false);
    assert.equal(window.location.href, oldUrl.replace('#section', '&chartView=data#section'), 'Data changes only the dedicated view parameter');
    assert.equal(window.history.state.marker, 42);
    await click(rail.querySelector('[aria-label="Hide sources panel"]'));
    assert.equal(rail.hidden, true);
    assert.equal(data.hidden, false, 'Hiding Sources does not hide Data');
    assert.ok(data.querySelector('table') === table, 'View and sidebar toggles retain the real table node');
    await click(document.querySelector('[data-inspector-reopen]'));
    assert.equal(data.hidden, false);
    assert.ok(data.querySelector('table') === table);
    await act(async () => tabs[1].dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Home', bubbles: true })));
    assert.ok(document.activeElement === tabs[0]);
    assert.equal(data.hidden, true);
    assert.equal(chart.hidden, false);
    assert.equal(window.location.href, oldUrl, 'Default Chart restores the original URL');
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
      assert.equal(data.hidden, true, `${slug}: providers do not auto-open Data`);
    } finally { await cleanup(); original.window.close(); }
  }
});

test('Trends source values retain a keyboard-reachable horizontal scroller in Data view', async () => {
  const cleanup = await mount(detail('neurotech-search-terms'), '', win => win.history.replaceState({}, '', '/field-velocity/neurotech-search-terms'));
  try {
    const data = document.querySelector('[data-graph-data]');
    await click(document.querySelector('[data-graph-view-tab="data"]'));
    assert.equal(data.hidden, false);
    const scroll = data.querySelector('.pc-table-scroll');
    assert.equal(scroll.getAttribute('tabindex'), '0', 'Removing the family disclosure must not remove its keyboard scroll affordance');
    scroll.focus();
    assert.ok(document.activeElement === scroll);
    assert.ok(scroll.querySelector('[data-trends-row]'));
  } finally { await cleanup(); }
});

test('fresh Data links restore the same face and keep recording settings; malformed view tokens are inert', async () => {
  const slug = 'simultaneous-neural-recordings';
  for (const [query, data] of [['chartView=data', true], ['chartView=table', false], ['chartView=data&chartView=data', false]]) {
    const cleanup = await mount(detail(slug), '', win => win.history.replaceState({}, '', `/field-velocity/${slug}?recordingView=optical&${query}`));
    try {
      assert.equal(document.querySelector('[data-graph-data]').hidden, !data);
      assert.equal(document.querySelector('[data-graph-chart]').hidden, data);
      assert.equal(document.querySelector('[data-recording-view-select]').value, 'optical');
      assert.equal(window.location.search, `?recordingView=optical&${query}`, 'Initial reads never rewrite the address');
    } finally { await cleanup(); }
  }
});

test('only deliberate deep links to the current dedicated chart carry Data; image URLs and peers stay on Chart', () => {
  const slug = 'simultaneous-neural-recordings';
  const start = 'https://person:private@atlas.example/neuro-atlas/field-velocity/';
  const initial = `${start}${slug}?chartView=data&recordingView=optical&token=private&tag=a&tag=b&utm_source=untrusted`;
  const copied = new URL(chartCopiedUrl(initial, slug));
  assert.equal(copied.searchParams.get('chartView'), 'data');
  assert.equal(copied.searchParams.get('recordingView'), 'optical');
  assert.equal(copied.username + copied.password, '');
  assert.ok(!copied.searchParams.has('tag') && !copied.searchParams.has('token'));
  assert.notEqual(copied.searchParams.get('utm_source'), 'untrusted');
  assert.equal(new URL(chartShareUrl(initial, slug)).searchParams.get('chartView'), null);
  assert.equal(new URL(chartCopiedUrl(initial, 'citation-latency')).searchParams.get('chartView'), null);
  assert.equal(new URL(chartCopiedUrl(`${initial}&chartView=data`, slug)).searchParams.get('chartView'), null);
  assert.ok(!graphNavigationHref('citation-latency', initial).includes('chartView'));
  const legacy = legacyGraphDestination('https://atlas.example/neuro-atlas/field-velocity?chartView=data&tag=a&tag=b#simultaneously-recorded-neurons', '/neuro-atlas');
  assert.equal(legacy, '/neuro-atlas/field-velocity/simultaneous-neural-recordings?tag=a&tag=b');
  const entry = fieldVelocityGraph(slug);
  for (const path of ['field-velocity#simultaneously-recorded-neurons', 'field-velocity/citation-latency']) {
    const other = new URL(`https://atlas.example/neuro-atlas/${path}`);
    assert.equal(updateDedicatedChartViewUrl(other, entry, 'data'), other, 'Only the active dedicated chart may write Data state');
  }
  const literal = new URL(`https://atlas.example/neuro-atlas/field-velocity/${slug}??flag#section`);
  const data = updateDedicatedChartViewUrl(literal, entry, 'data');
  assert.equal(data.search, '??flag&chartView=data');
  assert.equal(updateDedicatedChartViewUrl(data, entry, 'chart').href, literal.href);
});

test('the dedicated Data view suspends floating chart measurements and unregisters PNG capture', async () => {
  const slug = 'neurotech-search-terms';
  const cleanup = await mount(detail(slug), '', win => {
    win.history.replaceState({}, '', `/field-velocity/${slug}`);
    win.SVGElement.prototype.getScreenCTM = () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 });
    win.SVGElement.prototype.setPointerCapture = () => {};
    win.SVGElement.prototype.hasPointerCapture = () => false;
  });
  try {
    const svg = document.querySelector('[data-graph-chart] .gt-plot svg');
    const move = (type, x) => svg.dispatchEvent(new window.PointerEvent(type, { bubbles: true, clientX: x, clientY: 120, button: 0, pointerId: 1, isPrimary: true }));
    await act(async () => { move('pointerdown', 100); move('pointermove', 500); move('pointerup', 500); });
    assert.ok(document.body.querySelector('[data-chart-measure]'), 'A real drag produces a portaled readout');
    const registered = () => window.neuroAtlas.charts().find(chart => chart.anchor === slug).open;
    assert.equal(registered(), true);
    await click(document.querySelector('[data-graph-view-tab="data"]'));
    assert.equal(document.body.querySelector('[data-chart-measure]'), null, 'Body-level chart portal must disappear with the chart');
    assert.equal(registered(), false);
    await assert.rejects(window.neuroAtlas.exportChart(slug), /graph not ready/i);
    await click(document.querySelector('[data-graph-view-tab="chart"]'));
    assert.equal(registered(), true);
    assert.ok(document.body.querySelector('[data-chart-measure]'), 'Returning to Chart preserves the measurement');
  } finally { await cleanup(); }
});

test('no-JS fallback keeps actual family disclosures usable inline and does not present an empty Data action', () => {
  const dom = new JSDOM(renderToStaticMarkup(detail('latency-compression')));
  try {
    const doc = dom.window.document;
    assert.equal(doc.querySelector('[data-graph-data]').hidden, true, 'The empty portal target is hidden without JS');
    assert.equal(doc.querySelector('[data-graph-view-tab="data"]').closest('[role="tablist"]').hidden, true);
    const fallback = doc.querySelector('[data-graph-main] details.mx-table');
    assert.ok(fallback, 'The original source table retains its native inline fallback before targets mount');
    assert.equal(fallback.open, false);
    assert.equal(fallback.querySelectorAll('[data-latency-pair]').length, 5);
    fallback.querySelector('summary').click();
    assert.equal(fallback.open, true, 'No JavaScript is required to read the fallback evidence');
  } finally { dom.window.close(); }
});

test('Data and source downloads follow the selected recording view across Chart/Data switches', async () => {
  const cleanup = await mount(detail('simultaneous-neural-recordings'), '', win => win.history.replaceState({}, '', '/field-velocity/simultaneous-neural-recordings'));
  try {
    const data = document.querySelector('[data-graph-data]');
    const selector = document.querySelector('[data-recording-view-select]');
    await act(async () => { selector.value = 'optical'; selector.dispatchEvent(new Event('change', { bubbles: true })); });
    const selectedUrl = window.location.href;
    await click(document.querySelector('[data-graph-view-tab="data"]'));
    assert.ok(document.querySelector('[data-graph-data]') === data);
    assert.equal(data.hidden, false);
    const view = RECORDING_VIEWS.find(view => view.id === 'optical');
    assert.equal(data.querySelectorAll('.mx-table [data-source-observation]').length, view.points.length);
    const exported = JSON.parse(decodeURIComponent(data.querySelector('[data-recording-source-json]').getAttribute('href').split(',')[1]));
    assert.deepEqual(exported.view, view, 'The relocated download still comes from the selected producer view');
    assert.equal(data.querySelector('[data-recording-source-csv]').getAttribute('download'), 'neuro-atlas-recording-optical.csv');
    assert.ok(data.querySelector('[data-recording-history]'), 'Changing view does not discard the independent inherited history body');
    await click(document.querySelector('[data-graph-view-tab="chart"]'));
    assert.ok(document.querySelector('[data-recording-view-select]') === selector);
    assert.equal(selector.value, 'optical');
    assert.equal(window.location.href, selectedUrl);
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
  const cleanup = await mount(React.createElement(Harness), '', win => win.history.replaceState({}, '', '/field-velocity/neurotech-papers-per-year'));
  try {
    await settle();
    const data = document.querySelector('[data-graph-data]');
    const source = () => JSON.parse(decodeURIComponent(data.querySelector('a[download$="-source.json"]').getAttribute('href').split(',')[1]));
    assert.deepEqual(source().tables.nt_yearly, bundled.tables.nt_yearly);
    await click(document.querySelector('[data-graph-view-tab="data"]'));
    await click(document.querySelector('[aria-label="Hide sources panel"]'));
    await act(async () => replace(next));
    await settle();
    assert.ok(document.querySelector('[data-graph-data]') === data);
    assert.equal(data.hidden, false);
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

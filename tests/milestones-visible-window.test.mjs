import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import { readFileSync } from 'node:fs';
import MilestonesPageModule from '../src/app/milestones/page.tsx';
const MilestonesPage = MilestonesPageModule.default ?? MilestonesPageModule;

globalThis.React = React;
// Native/raw only: the visible plot horizon is not the wider source inventory.
const rows = JSON.parse(readFileSync(new URL('../src/data/milestones.json', import.meta.url), 'utf8'));
const knownYears = new Set(rows.filter(row => row.date).map(row => row.date.slice(0, 4)));
const headerContract = html => {
  const dom = new JSDOM(html);
  try {
    const hero = dom.window.document.querySelector('section');
    assert.ok(hero, 'actual page hero');
    assert.match(hero.textContent, /2024–26on one continuous timeline/);
    assert.doesNotMatch(hero.textContent, /2022–26years on the timeline/);
    assert.match(hero.textContent, new RegExp(`${rows.length}tracked events`));
    const metadata = [...hero.firstElementChild.children].filter(element => element.tagName === 'SPAN');
    assert.equal(metadata.at(-1).textContent, `${knownYears.size} years`, 'undated records do not add a source-coverage year');
    const overview = dom.window.document.querySelector('[data-milestone-overview]');
    assert.ok(overview, 'actual timeline year controls');
    const visibleYears = [...overview.querySelectorAll('button[aria-label^="Focus "]')].map(element => {
      const match = /^Focus (\d{4}):/.exec(element.getAttribute('aria-label') ?? '');
      assert.ok(match, 'every plotted year has its real accessible year');
      return Number(match[1]);
    });
    assert.deepEqual(visibleYears, [2024, 2025, 2026], 'badge agrees with actual plot-year controls, not source-coverage years');
    const yearLines = [...dom.window.document.querySelectorAll('[data-milestone-plot] [data-milestone-year]')].map(el => Number(el.getAttribute('data-milestone-year')));
    assert.deepEqual(yearLines, [2024, 2025, 2026], 'the one plotted axis spans exactly the badge years');
  } finally { dom.window.close(); }
};

test('Milestones page badge matches the native 2024–26 plotting window while source coverage counts only dated years', async () => {
  assert.ok(rows.some(row => row.sourceUrl === 'https://cordis.europa.eu/project/id/190118958' && row.date === '2023-04-06'), 'the former undated CorTec disclosure now has its documented signing date');
  assert.ok([...knownYears].some(year => Number(year) < 2024), 'raw source coverage is wider than the visible plotting horizon');
  const html = renderToStaticMarkup(await MilestonesPage());
  headerContract(html);
  for (const [before, after] of [['2024–26', '2022–26'], ['>on one continuous timeline<', '>years on the timeline<'], [`${knownYears.size} years`, `${knownYears.size + 1} years`]]) {
    assert.ok(html.includes(before), 'negative control must mutate real rendered output: ' + before);
    assert.throws(() => headerContract(html.replace(before, after)), assert.AssertionError, 'regression rejects: ' + after);
  }
});

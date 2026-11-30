import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import { MilestoneSourceContext } from '../src/components/milestone-source-context.tsx';
import rows from '../src/data/milestones.json' with { type: 'json' };
import { capitalExclusionLabel } from '../src/lib/funding-capital.mjs';
import * as PageModule from '../src/app/milestones/page.tsx';
const MilestonesPage = PageModule.default?.default ?? PageModule.default;

globalThis.React = React;

test('the CorTec grant source renders its documented signing date', () => {
  const row = rows.find(r => r.sourceUrl === 'https://cordis.europa.eu/project/id/190118958');
  assert.ok(row, 'Use the actual source-backed CorTec grant');
  const dom = new JSDOM(renderToStaticMarkup(React.createElement(MilestoneSourceContext, { source: row.sourceUrl })));
  try {
    const context = dom.window.document.querySelector('#source-context');
    assert.ok(context.textContent.includes(row.company));
    assert.ok(context.textContent.includes(row.note));
    assert.match(context.textContent, /Event date Apr 6, 2023/);
    assert.equal(context.querySelector('time')?.getAttribute('datetime'), '2023-04-06');
    assert.equal(context.querySelector('a').href, row.sourceUrl);
  } finally { dom.window.close(); }
});

test('the Milestones coverage year count omits the undated shelf', async () => {
  const html = renderToStaticMarkup(await MilestonesPage({}));
  const years = new Set(rows.filter(r => r.date).map(r => r.date.slice(0,4))).size;
  assert.equal(html.includes(`${years} years`), true, 'Coverage counts only actual dated years');
});

test('an overlapping disclosure label describes financing overlap without inferring conversion', () => {
  const row = rows.find(r => r.slug === 'nia-therapeutics' && r.capitalTreatment === 'overlap-unresolved');
  assert.ok(row, 'Use the actual press-to-offering mapping gap');
  assert.equal(capitalExclusionLabel(row), 'Excluded from indexed total — financing overlap unresolved');
});

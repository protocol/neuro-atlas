import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import { MilestoneSourceContext } from '../src/components/milestone-source-context.tsx';
import { FundingSourceContext } from '../src/components/funding-source-context.tsx';
import { countedCapital } from '../src/lib/funding-capital.mjs';
import { sha256 } from '../scripts/qa/build-reviewed-delta.mjs';
import { NEURACLE_NEO_DELTA, rewindNeoFile, rewindNeuroAiCatalog } from './helpers/neuracle-neo-delta.mjs';
import { rewindAcquisitionFile } from './helpers/neuromodulation-acquisition-delta.mjs';

const readData = file => JSON.parse(readFileSync(new URL(`../src/data/${file}`, import.meta.url), 'utf8'));
const huashan = 'https://news.fudan.edu.cn/2026/0715/c237a149847/page.htm';
const xinmin = 'https://paper.xinmin.cn/html/xmwb/2026-11-13/6/252131.html';
const yicai = 'https://www.yicaiglobal.com/news/chinas-braincomputer-interface-industry-gains-momentum-as-implant-numbers-hit-120';
const shanghaiSecuritiesNews = 'https://finance.sina.com.cn/stock/hyyj/2026-12-07/doc-inkchcza3498532.shtml';
const regulator = 'https://yjj.sh.gov.cn/zjyw/20260313/04985a5fbe284e9c806ff5f370cb00b2.html';
const prospectus = 'https://static.sse.com.cn/stock/disclosure/announcement/c/202609/002198_20260929_0YC5.pdf#page=205';

function withDocument(component, props, check) {
  const { window } = new JSDOM(renderToStaticMarkup(React.createElement(component, props)));
  try { check(window.document); } finally { window.close(); }
}

function commercialMilestone(date, dateBasis, sourceUrl, activity) {
  const rows = readData('milestones.json').filter(row => row.slug === 'neuracle' && row.date === date);
  assert.equal(rows.length, 1, `One dated Neuracle milestone on ${date}`);
  const [row] = rows;
  assert.deepEqual({ stage: row.stage, scope: row.scope, datePrecision: row.datePrecision, dateBasis: row.dateBasis, sourceUrl: row.sourceUrl, activity: row.activity },
    { stage: 'commercial', scope: 'bci', datePrecision: 'day', dateBasis, sourceUrl, activity });
  assert.equal(row.amountUsdM, null);
  assert.equal(countedCapital(row), 0);
  return row;
}

test('the July 13 NEO prescription and completed commercial implant are one dated milestone with both sources', () => {
  const row = commercialMilestone('2026-07-13', 'event', huashan, 'first commercial implant');
  assert.match(row.note, /Huashan Hospital.*first.*prescription.*completed.*same day/);
  assert.match(row.note, /Xinmin Evening News identifies the device as Neuracle NEO/);
  withDocument(MilestoneSourceContext, { source: huashan }, doc => {
    assert.equal(doc.querySelector('time')?.dateTime, '2026-07-13');
    assert.equal(doc.querySelector('h3')?.textContent, 'Neuracle · first commercial implant');
    assert.deepEqual([...doc.querySelectorAll('li a')].map(a => a.href), [huashan, xinmin]);
  });
});

test('December commercial adoption shows the cumulative December 5 checkpoint on its December 7 reporting date', () => {
  const row = commercialMilestone('2026-12-07', 'reported', yicai, '14 commercial implants');
  assert.match(row.note, /Yicai reported.*14 commercial implant procedures as of December 5/);
  withDocument(MilestoneSourceContext, { source: yicai }, doc => {
    assert.match(doc.querySelector('li p')?.textContent, /Reported/);
    assert.equal(doc.querySelector('time')?.dateTime, '2026-12-07');
    assert.deepEqual([...doc.querySelectorAll('li a')].map(a => a.href), [yicai, shanghaiSecuritiesNews]);
  });
  const november = commercialMilestone('2026-11-13', 'reported', xinmin, 'adoption');
  assert.match(november.note, /12 commercial implants.*Shanghai Huibao supplementary insurance.*up to 30%/);
});

test('the existing March approval and regulatory marker use the certificate’s first approval date and cite both sources', () => {
  const row = commercialMilestone('2026-03-13', 'event', regulator, 'approval');
  assert.match(row.note, /first approval.*March 13, 2026.*国械注准20263120537/);
  const marker = readData('funding-index.json').milestones.filter(row => row.companySlug === 'neuracle-technology' && row.marker === 'NMPA');
  assert.equal(marker.length, 1);
  assert.equal(marker[0].dateBasis, 'event');
  assert.equal(marker[0].datePrecision, 'day');
  assert.equal(marker[0].announcedOn, row.date);
  assert.equal(marker[0].sourceUrl, regulator);
  for (const Context of [MilestoneSourceContext, FundingSourceContext]) {
    for (const source of [regulator, prospectus]) {
      withDocument(Context, { source }, doc => {
        assert.match(doc.querySelector('time')?.parentElement.textContent, /Event date/);
        assert.equal(doc.querySelector('time')?.dateTime, '2026-03-13');
        assert.deepEqual([...doc.querySelectorAll('#source-context a')].map(a => a.href), [regulator, prospectus]);
        assert.match(doc.querySelector(`a[href="${prospectus}"]`)?.textContent, /Neuracle.*first approval/);
      });
    }
  }
});

test('the exact Neuracle and Globe edits reverse to the pre-update bytes and reject tampering', () => {
  assert.equal(NEURACLE_NEO_DELTA.baselineSha, 'b57c7ba769ebba69579ce6ee7fa8e64e760c12eb');
  for (const entry of NEURACLE_NEO_DELTA.files) {
    const raw = rewindNeuroAiCatalog(rewindAcquisitionFile(readFileSync(new URL(`../${entry.path}`, import.meta.url), 'utf8'), entry.path, true), entry.path);
    assert.equal(sha256(raw), entry.afterSha256, entry.path);
    const prior = rewindNeoFile(raw, entry.path, true);
    assert.equal(sha256(prior), entry.beforeSha256, entry.path);
    assert.equal(rewindNeoFile(prior, entry.path, true), prior, 'Older checkpoints stay intact');
    const tampered = entry.path.endsWith('.tsx')
      ? raw.replace(/Carter Sciences’ Neurotech Globe|@\/components\/supporting-record-source/, '$&!')
      : raw.replace('国械注准20263120537', '国械注准20263120538');
    assert.notEqual(tampered, raw, entry.path);
    assert.throws(() => rewindNeoFile(tampered, entry.path), assert.AssertionError, entry.path);
  }
});

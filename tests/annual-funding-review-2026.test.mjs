import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import { countedCapital } from '../src/lib/funding-capital.mjs';
import { buildFundingYearComparisons } from '../src/lib/funding-year-comparison.ts';
import { FundingYearComparison } from '../src/components/funding-year-comparison.tsx';
import { MilestoneTimeline } from '../src/components/milestone-timeline.tsx';
import { MilestoneSourceContext } from '../src/components/milestone-source-context.tsx';
import { ANNUAL_REVIEW_DELTA, rewindAnnualReviewFile } from './helpers/annual-funding-review-delta.mjs';
import { sha256 } from '../scripts/qa/build-reviewed-delta.mjs';
import { beforeNotables68File } from './helpers/notables-68-baseline.mjs';

globalThis.React = React;
const data = (file) => JSON.parse(readFileSync(new URL(`../src/data/${file}.json`, import.meta.url), 'utf8'));
const funding = data('funding-index');
const milestones = data('milestones');
const gestala = 'https://www.gestala.com/news/32';
const stairmed = 'https://m.10jqka.com.cn/20261028/c681199560.shtml';
const stairmedClinical = 'https://finance.sina.cn/stock/jdts/2026-10-28/detail-iniwttse3460362.d.html';
const abilityStudy = 'https://www.prnewswire.com/news-releases/ability-neurotech-receives-imdd-approval-to-start-clinical-trial-for-chronic-implantation-of-brain-computer-interface-in-als-patients-302781809.html';
const abilityRecording = 'https://www.prnewswire.com/news-releases/ability-neurotech-announces-first-in-human-testing-for-novel-brain-computer-interface-technology-302830611.html';
const cms = 'https://www.cms.gov/training-education/medicare-learning-network/newsletter/mln-connects-newsletter-december-3-2026#_Toc247028604';
const cmsAddendum = 'https://www.cms.gov/files/zip/april-1-2027-icd-10-pcs-addendum.zip';
const review = 'https://theneurotechnewsletter.substack.com/p/the-neurotech-funding-review-2026';
const one = (rows, sourceUrl) => {
  const result = rows.filter(row => row.sourceUrl === sourceUrl);
  assert.equal(result.length, 1, `exactly one source record: ${sourceUrl}`);
  return result[0];
};

test('Gestala’s third round adds one shared announcement-date financing floor without replacing the prior rounds', () => {
  const round = one(funding.rounds, gestala);
  const point = one(milestones, gestala);
  assert.equal(round.companySlug, 'gestala');
  assert.equal(round.announcedOn, '2026-12-04');
  assert.equal(round.dateBasis, 'announcement');
  assert.equal(round.stage, 'Pre-A');
  assert.match(round.displayAmount, /Over RMB 300m/);
  assert.equal(round.fx.amountNativeM, 300);
  assert.equal(round.fx.nativePerUsd, 6.6701);
  assert.equal(round.fx.investmentDate, null);
  assert.equal(round.fx.rateDate, '2026-12-04');
  assert.equal(countedCapital(round), 300 / 6.6701);
  assert.equal(countedCapital(point), countedCapital(round));
  assert.match(point.activity, /^Over RMB 300m/);
  assert.deepEqual(funding.rounds.filter(row => row.companySlug === 'gestala').map(row => row.announcedOn).sort(), ['2026-03-11', '2026-07-03', '2026-12-04']);
});

test('StairMed’s reported implant count is clinical; its H2 financing disclosure stays out of totals', () => {
  const row = one(milestones, stairmedClinical);
  assert.equal(row.stage, 'clinical');
  assert.equal(row.date, '2026-10-28');
  assert.equal(row.dateBasis, 'reported');
  assert.equal(row.amountUsdM, null);
  assert.match(row.note, /42 long-term implantations to date/);
  const h2 = funding.rounds.find(row => row.sourceUrl === stairmed);
  assert.equal(h2.capitalTreatment, 'scope-unresolved');
  assert.equal(countedCapital(h2), 0);
});

test('ABILITY’s chronic ALS study approval and acute human recording remain separate events', () => {
  const study = one(milestones, abilityStudy);
  const recording = one(milestones, abilityRecording);
  assert.equal(study.company, 'ABILITY Neurotech');
  assert.equal(recording.company, study.company);
  assert.deepEqual([study.date, recording.date], ['2026-05-26', '2026-07-21']);
  assert.deepEqual([study.stage, recording.stage], ['clinical', 'clinical']);
  assert.match(study.note, /approval from the Dutch research ethics committee NedMec/);
  assert.match(recording.note, /recorded neural activity during surgery/);
  assert.equal(funding.companies.some(company => company.slug === 'ability-neurotech'), false);
});

test('CMS coding announcement is visible in the 2026 clinical timeline with the separate April 2027 effective date', () => {
  const row = one(milestones, cms);
  assert.deepEqual([row.date, row.dateBasis, row.stage, row.scope], ['2026-12-03', 'announcement', 'clinical', 'bci']);
  assert.match(row.note, /April 1, 2027/);
  for (const code of ['XNH10JC', 'X0H008C', 'X0H009C']) assert.ok(row.note.includes(code), code);
  assert.match(row.note, /Coverage and payment are separate decisions/);
  assert.equal(funding.milestones.some(row => row.sourceUrl === cms), false);
  const dom = new JSDOM(renderToStaticMarkup(React.createElement(MilestoneTimeline)));
  try {
    assert.equal(dom.window.document.querySelectorAll(`.milestone-year-scroll a[href="${cms}"]`).length, 1);
  } finally { dom.window.close(); }
});

test('the 2026 external market benchmark sits outside the compared totals and funding sources', () => {
  const comparisons = buildFundingYearComparisons(funding, '2026-12-18');
  const dom = new JSDOM(renderToStaticMarkup(React.createElement(FundingYearComparison, { comparisons, reviewedAsOf: funding.summary.asOf })));
  try {
    const doc = dom.window.document;
    const benchmark = doc.querySelector('[data-funding-market-context]');
    assert.ok(benchmark);
    assert.match(benchmark.textContent, /\$3\.63B in disclosed private neurotech funding/);
    assert.match(benchmark.textContent, /retinal and prosthetic interfaces/);
    assert.equal(benchmark.querySelector('a').getAttribute('href'), review);
    assert.equal(doc.querySelector('dl').contains(benchmark), false);
    assert.equal(doc.querySelector(`[data-funding-source-year] a[href="${review}"]`), null);
    assert.equal(comparisons[0].selected.records.filter(row => row.sourceUrl === gestala).length, 1);
  } finally { dom.window.close(); }
});

// Rewind the later MaleCNS citation before replaying the frozen funding checkpoint.
// The checkpoint's original digest still verifies every other byte and row.
function beforeMaleCnsStudy(raw) {
  const catalog = JSON.parse(raw);
  assert.equal(JSON.stringify(catalog, null, 2) + '\n', raw);
  const doi = 'https://doi.org/10.1016/j.cell.2026.08.015';
  assert.equal(Object.values(catalog).flat().filter(([url]) => url === doi).length, 1);
  const index = catalog.studies.findIndex(([url]) => url === doi);
  assert.deepEqual(catalog.studies[index], [doi, 'Berg et al. — Sexual dimorphism in the complete Drosophila male central nervous system connectome (Cell, 2026)']);
  assert.equal(catalog.studies[index - 1][0], 'https://doi.org/10.1016/j.cell.2022.01.023');
  catalog.studies.splice(index, 1);
  return JSON.stringify(catalog, null, 2) + '\n';
}

test('the scoped historical inverse reconstructs exact prior bytes and rejects changes to the reviewed additions', () => {
  assert.equal(ANNUAL_REVIEW_DELTA.baselineSha, 'bd1ba85daeb0877208e608e41cc38c02b826b3b7');
  assert.equal(ANNUAL_REVIEW_DELTA.files.length, 6);
  for (const entry of ANNUAL_REVIEW_DELTA.files) {
    const current = beforeNotables68File(readFileSync(new URL('../' + entry.path, import.meta.url), 'utf8'), entry.path);
    const raw = entry.path === 'src/data/methodology-sources.json' ? beforeMaleCnsStudy(current) : current;
    assert.equal(sha256(raw), entry.afterSha256, entry.path);
    const prior = rewindAnnualReviewFile(raw, entry.path, true);
    assert.equal(sha256(prior), entry.beforeSha256, entry.path);
    assert.equal(rewindAnnualReviewFile(prior, entry.path, true), prior, 'historical inputs already at their checkpoint pass through');
    const edited = raw.replaceAll(gestala, `${gestala}?unreviewed`);
    assert.notEqual(edited, raw);
    assert.throws(() => rewindAnnualReviewFile(edited, entry.path), assert.AssertionError);
  }
  const file = 'src/data/milestones.json';
  const historicalMilestones = JSON.parse(beforeNotables68File(JSON.stringify(milestones, null, 2), 'src/data/milestones.json'));
  const changed = structuredClone(historicalMilestones);
  changed[0].note += ' Unrelated mutation.';
  const restored = JSON.parse(rewindAnnualReviewFile(JSON.stringify(changed, null, 2), file));
  assert.equal(restored.length, historicalMilestones.length - 5);
  assert.equal(restored[0].note, changed[0].note, 'an older mutation still reaches its own historical assertions');
});

test('the CMS source context links both the dated announcement and the actual code addendum', () => {
  const dom = new JSDOM(renderToStaticMarkup(React.createElement(MilestoneSourceContext, { source: cms })));
  try {
    const section = dom.window.document.querySelector('#source-context');
    assert.ok(section);
    assert.ok(section.querySelector(`a[href="${cms}"]`));
    assert.ok(section.querySelector(`a[href="${cmsAddendum}"]`));
    assert.match(section.textContent, /CMS coding announcement/);
  } finally { dom.window.close(); }
});

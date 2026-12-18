import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import { MilestoneTimeline } from '../src/components/milestone-timeline.tsx';
import { restoreReviewedFile, validateReviewedFilesFixture } from '../scripts/qa/build-reviewed-delta.mjs';
import { applyReviewedDelta } from '../scripts/qa/reviewed-delta.mjs';
import { parseCsv } from '../scripts/lib/funding-index.mjs';
import { beforeLeadershipCorrection } from './helpers/notables-63-leadership-baseline.mjs';
import { beforeKaonMilestoneFile } from './helpers/kaon-milestone-baseline.mjs';
import { rewindNeoFile } from './helpers/neuracle-neo-delta.mjs';
const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const reviewed = file => beforeLeadershipCorrection(beforeKaonMilestoneFile(read(file), file), file);
const hash = text => createHash('sha256').update(text).digest('hex');
const fixture = validateReviewedFilesFixture(JSON.parse(read('tests/fixtures/notables-67-delta.json')));
const timeline = JSON.parse(read('src/data/milestones.json'));
const funding = JSON.parse(read('src/data/funding-index.json'));
const urls = [
  'https://www.biospace.com/press-releases/axoft-unveils-meaningful-clinical-momentum-of-its-ultra-soft-fleuron-brain-computer-interface-probes',
  'https://paradromics.com/news/paradromics-advances-high-performance-ai-computing-for-brain-computer-interfaces-with-nvidia/',
  'https://neuralink.com/updates/neuralink-receives-fda-approval-to-launch-link-pivotal-study/',
];
const originals = Object.fromEntries(fixture.files.map(entry => [entry.path, restoreReviewedFile(reviewed(entry.path), fixture, entry.path)]));

test('Notables 67 is an exact five-file delta with every original byte and unrelated record preserved', () => {
  assert.equal(fixture.baselineSha, 'd3209f28216759b03bb51a91462ff97b92161f91');
  assert.deepEqual(fixture.files.map(f => f.path).sort(), ['data/market-memo-q1-2026/milestones.csv','data/funding-index/milestones.csv','src/data/milestones.json','src/data/funding-index.json','src/data/methodology-sources.json'].sort());
  for (const entry of fixture.files) {
    const raw = reviewed(entry.path), before = originals[entry.path];
    assert.equal(hash(raw), entry.afterSha256, entry.path);
    assert.equal(hash(before), entry.beforeSha256, entry.path);
    const parsed = entry.encoding === 'json' ? JSON.parse(before) : before.split('\n');
    const applied = applyReviewedDelta(parsed, entry.delta);
    const encoded = entry.encoding === 'json' ? JSON.stringify(applied,null,entry.afterFormat.space)+(entry.afterFormat.finalNewline?'\n':'') : applied.join('\n');
    assert.equal(encoded,raw);
  }
  const oldTimeline = JSON.parse(originals['src/data/milestones.json']);
  assert.deepEqual(JSON.parse(reviewed('src/data/milestones.json')).filter(row => !urls.includes(row.sourceUrl)),oldTimeline);
  const oldCanonical = parseCsv(originals['data/market-memo-q1-2026/milestones.csv']);
  assert.deepEqual(parseCsv(reviewed('data/market-memo-q1-2026/milestones.csv')).filter(row => !urls.includes(row.source_url)),oldCanonical);
  const originalFunding = JSON.parse(originals['src/data/funding-index.json']);
  const restoredFunding = JSON.parse(reviewed('src/data/funding-index.json'));
  restoredFunding.milestones = restoredFunding.milestones.filter(row => row.sourceUrl !== urls[2]);
  restoredFunding.summary.regulatoryMilestones--;
  assert.deepEqual(restoredFunding, originalFunding, 'No financing, investor, company, amount, as-of or coverage change');
});

test('Notables 67 dates, evidence classes, clinical scope and regulatory treatment are explicit', () => {
  const rows = urls.map(url => { const matches=timeline.filter(row=>row.sourceUrl===url);assert.equal(matches.length,1);return matches[0]; });
  assert.deepEqual(rows.map(row=>[row.company,row.date,row.dateBasis,row.stage,row.activity,row.amountUsdM]),[
    ['Axoft','2026-11-19','announcement','clinical','research',null],
    ['Paradromics','2026-11-23','announcement','commercial','partner',null],
    ['Neuralink','2026-11-25','announcement','clinical','IDE',null],
  ]);
  assert.match(rows[0].note,/temporary intraoperative/);
  assert.match(rows[0].note,/cohort overlap is undisclosed/i);
  assert.match(rows[0].note,/Company-reported conference/);
  assert.match(rows[1].note,/planned/);assert.match(rows[1].note,/latency targets describe the roadmap/);
  assert.match(rows[2].note,/announcement date/);assert.match(rows[2].note,/company-reported/i);assert.match(rows[2].note,/remains investigational/);
  const markers=funding.milestones.filter(row=>row.sourceUrl===urls[2]);assert.equal(markers.length,1);
  assert.equal(markers[0].marker,'IDE');assert.equal(markers[0].companySlug,'neuralink');
  assert.equal(funding.rounds.filter(row=>urls.includes(row.sourceUrl)).length,0);
  const path = 'data/funding-index/milestones.csv';
  const canonicalMarkers=parseCsv(rewindNeoFile(read(path), path));
  const oldMarkers=parseCsv(originals['data/funding-index/milestones.csv']);
  assert.deepEqual(canonicalMarkers.filter(row=>row.source_url!==urls[2]),oldMarkers);
});

test('Notables 67 adds only six classified source links without changing earlier entries', () => {
  const before=JSON.parse(originals['src/data/methodology-sources.json']);const after=JSON.parse(reviewed('src/data/methodology-sources.json'));
  for(const k of Object.keys(before)) assert.deepEqual(after[k].slice(0,before[k].length),before[k]);
  assert.equal(after.disclosures.length-before.disclosures.length,5);
  assert.equal(after.discovery.length-before.discovery.length,1);
  const added=after.disclosures.slice(before.disclosures.length).map(([u])=>u);
  for(const u of urls) assert.ok(added.includes(u));
  assert.match(after.disclosures.at(-1)[1],/reporting/);
  assert.deepEqual(after.discovery.at(-1),['https://neurotechnology.substack.com/p/notables-67','Neurotech Futures — Notables #67 (Dec 3, 2026; discovery)']);
});

test('Notables 67 reviewed additions reject tampering and unlisted mutations remain visible', () => {
  for(const entry of fixture.files) {
    const raw=reviewed(entry.path);
    const value=entry.encoding==='json'?JSON.parse(raw):raw.split('\n');
    const encode=v=>entry.encoding==='json'?JSON.stringify(v,null,entry.afterFormat.space)+(entry.afterFormat.finalNewline?'\n':''):v.join('\n');
    for(const change of entry.delta.changes) {
      if(!change.edits) continue;
      for(const edit of change.edits) {
        const changed=structuredClone(value);let target=changed;for(const k of change.path) target=target[k];
        target[edit.afterIndex]='UNREVIEWED';
        assert.throws(()=>restoreReviewedFile(encode(changed),fixture,entry.path),assert.AssertionError);
      }
    }
    const unknown=structuredClone(value);
    if(Array.isArray(unknown)) {
      if(typeof unknown[0]==='string') unknown[0]+=' UNREVIEWED';else unknown[0].unreviewed=true;
    } else unknown.unreviewed=true;
    const restored=restoreReviewedFile(encode(unknown),fixture,entry.path);
    assert.notEqual(hash(restored),entry.beforeSha256);
  }
});

test('Notables 67 events are actually rendered in the 2026 timeline year', () => {
  const doc=new JSDOM(renderToStaticMarkup(React.createElement(MilestoneTimeline))).window.document;
  const frame = doc.querySelector('[aria-label^="2026 timeline."]');
  assert.ok(frame, 'Actual 2026 timeline frame');
  for(const url of urls) {
    const marks=[...frame.querySelectorAll('a[href]')].filter(el=>el.getAttribute('href')===url);
    assert.equal(marks.length,1,url);
  }
  assert.match(read('src/components/milestone-timeline.tsx'),/const YEARS = \[2024, 2025, 2026\]/);
  const provenance=read('data/notables/notables-67.md');
  assert.match(provenance,/no auto-merge/);assert.match(provenance,/Routine leadership appointments remain excluded/);
  assert.match(provenance,/No implant-count or field-velocity series is updated/);
});

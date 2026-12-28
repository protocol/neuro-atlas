import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import { MilestoneTimeline } from '../src/components/milestone-timeline.tsx';
import { restoreReviewedFile, validateReviewedFilesFixture } from '../scripts/qa/build-reviewed-delta.mjs';
import { parseCsv } from '../scripts/lib/funding-index.mjs';
import { beforeNotables68File, beforeNotables68Rows } from './helpers/notables-68-baseline.mjs';
import { rewindAnnualReviewFile } from './helpers/annual-funding-review-delta.mjs';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const sha = s => createHash('sha256').update(s).digest('hex');
const fixture = validateReviewedFilesFixture(JSON.parse(read('tests/fixtures/notables-68-delta.json')));
const timeline = JSON.parse(read('src/data/milestones.json'));
const prior = JSON.parse(restoreReviewedFile(read('src/data/milestones.json'), fixture, 'src/data/milestones.json'));
const added = timeline.slice(prior.length);
const expected = [
 ['NeuroXess','speech BCI trial','clinical','2026-12-08',null],
 ['Neuralink','independent arm use','clinical','2026-12-08',null],
 ['Axoft','grant','capital','2026-12-09',1],
 ['NeuroBionics','grant','capital','2026-12-09',0.85],
 ['Neuralink','grant','capital','2026-12-10',5.842037],
 ['Paradromics','eligibility amendment approved','clinical','2026-12-17',null],
];

test('Notables 68 is an exact three-file append-only delta from untouched main', () => {
 assert.equal(fixture.baselineSha,'75485269cb885e90ffb664b4caff31dfd2bcbd2b');
 assert.deepEqual(fixture.files.map(f=>f.path).sort(),['data/market-memo-q1-2026/milestones.csv','src/data/milestones.json','src/data/methodology-sources.json'].sort());
 for(const entry of fixture.files){
  const raw=read(entry.path);assert.equal(sha(raw),entry.afterSha256,entry.path);
  const restored=beforeNotables68File(raw,entry.path);assert.equal(sha(restored),entry.beforeSha256,entry.path);
  assert.equal(beforeNotables68File(restored,entry.path),restored,'Old endpoints pass through');
 }
 assert.deepEqual(timeline.slice(0,prior.length),prior);
 const oldCsv=parseCsv(beforeNotables68File(read('data/market-memo-q1-2026/milestones.csv'),'data/market-memo-q1-2026/milestones.csv'));
 assert.deepEqual(beforeNotables68Rows(parseCsv(read('data/market-memo-q1-2026/milestones.csv')),'data/market-memo-q1-2026/milestones.csv'),oldCsv);
 const catalog=JSON.parse(read('src/data/methodology-sources.json'));
 const oldCatalog=JSON.parse(beforeNotables68File(read('src/data/methodology-sources.json'),'src/data/methodology-sources.json'));
 for(const key of Object.keys(oldCatalog))assert.deepEqual(catalog[key].slice(0,oldCatalog[key].length),oldCatalog[key]);
});

test('Notables 68 dates, USD award amounts and trial semantics remain source-qualified',()=>{
 assert.deepEqual(added.map(m=>[m.company,m.activity,m.stage,m.date,m.amountUsdM]),expected);
 for(const m of added){assert.equal(m.dateBasis,'announcement');assert.equal(m.datePrecision,'day');assert.equal(m.scope,m.company==='NeuroBionics'?'broader':'bci');assert.equal(m.fx,undefined);}
 assert.match(added[2].note,/CEO separately reported an opened ISO 7 cleanroom foundry/);
 assert.match(added[2].note,/opening day and relationship to the full funded project were not established/);
 assert.match(added[0].note,/later medical-device registration/);assert.match(added[0].note,/first-participant implantation date were not disclosed/);
 assert.match(added[1].note,/company-reported/i);assert.match(added[1].note,/seven degrees/);assert.match(added[1].note,/remain investigational/);
 assert.match(added[3].note,/separate from the November ARIA award/);
 assert.match(added[4].note,/\$5,842,037/);assert.match(added[4].note,/more than \$100m project investment is not the grant amount/);
 assert.match(added[5].note,/Site investigator and IRB approvals and implementation were still to follow/);
 for(const m of added.filter(m=>m.activity==='grant'))assert.match(m.note,/excluded from indexed financing totals and the Funding index/);
 const rowKeys=timeline.map(m=>[m.company,m.activity,m.date].join('|'));
 for(const m of added)assert.equal(rowKeys.filter(k=>k===[m.company,m.activity,m.date].join('|')).length,1);
});

test('Notables 68 does not change Funding index, FX, generator, UI, route or auth bytes',()=>{
 const unchanged={
 'data/funding-index/companies.csv':'2965ff75a3e455231e08b165ccdd9d1157599c37ce8714e5b23f3849d0b691e0',
 'data/funding-index/rounds.csv':'bc2bd4a0903f46444329f943c7142f541b50815f4c1578733091fcae8ae39a0a',
 'data/funding-index/milestones.csv':'6508df91547fa39fb6eee287ee55a5baf4bbd35184d9870ec9408d8208673d3e',
 'data/funding-index/fx-conversions.json':'88684a02a4b6ffbd5e1b0147bbd97d21b1bc732dc90bbffa1b96a1f4a1bfd6bf',
 'src/data/funding-index.json':'a8e799faf1b8bb3da9b091de2abcaf6d6c0ffb7520b588d53441fe0a91b48a37',
 'scripts/generate-derived.mjs':'7edaca1b37dd4c9773b7199bb52f722452faaeaaa0532f7a9d19ece05f750c1a',
 'src/components/milestone-timeline.tsx':'b323c96552059625249e4efe421f071d9313bada41c3c863107a3476fc3128be',
 'next.config.ts':'f19086578cc024507604eea7da16ea80bc9e5eaf0bacceb573b4329a7a09ca0f',
 'src/proxy.ts':'8de4c957e663cc0133f51c1fedf581f43872e6ccd6dab3c62217047cf1ccf3ae',
 };
 for(const [file,hash]of Object.entries(unchanged))assert.equal(sha(read(file)),hash,file);
 const financed=rows=>rows.filter(m=>m.stage==='capital'&&!['grant','award'].includes(m.activity.toLowerCase()));
 assert.deepEqual(financed(timeline),financed(prior),'No newly financed capital record');
});

test('Notables 68 six source-linked marks actually render on the 2026 timeline',()=>{
 const dom=new JSDOM(renderToStaticMarkup(React.createElement(MilestoneTimeline)));
 try{
  const doc=dom.window.document;
  const frame=doc.querySelector('.milestone-year-scroll');assert.ok(frame);
  assert.ok(frame.querySelector('[data-milestone-year="2026"]'));
  for(const m of added){
   const marks=[...frame.querySelectorAll('a[href]')].filter(a=>a.getAttribute('href')===m.sourceUrl&&a.getAttribute('aria-label')===`${m.company} — ${m.activity}`);
   assert.equal(marks.length,1,m.company+' '+m.activity);
  }
 }finally{dom.window.close();}
});

test('Notables 68 exact inverse rejects edited additions while retaining prior-record mutation controls',()=>{
 for(const entry of fixture.files){
  const raw=read(entry.path),value=entry.encoding==='json'?JSON.parse(raw):raw.split('\n');
  const encode=v=>entry.encoding==='json'?JSON.stringify(v,null,entry.afterFormat.space)+(entry.afterFormat.finalNewline?'\n':''):v.join('\n');
  for(const change of entry.delta.changes){
   for(const edit of change.edits??[]){
    for(let i=0;i<edit.after.length;i++){
     const bad=structuredClone(value);let target=bad;for(const key of change.path)target=target[key];
     target[edit.afterIndex+i]='UNREVIEWED';
     assert.throws(()=>beforeNotables68File(encode(bad),entry.path),assert.AssertionError);
    }
   }
  }
 }
 const changed=structuredClone(timeline);changed[0].note+=' Unreviewed prior mutation.';
 const restored=JSON.parse(beforeNotables68File(JSON.stringify(changed,null,2),'src/data/milestones.json'));
 assert.equal(restored.length,prior.length);assert.equal(restored[0].note,changed[0].note);
 assert.notEqual(sha(JSON.stringify(restored,null,2)),fixture.files.find(f=>f.path==='src/data/milestones.json').beforeSha256);
});

test('Notables 68 retains original JSON byte guards through strict and non-strict historical readers',()=>{
 for(const file of ['src/data/milestones.json','src/data/methodology-sources.json']){
  const raw=read(file);
  for(const bad of [' '+raw,raw+'\n',raw.replaceAll('\n','\r\n')]){
   assert.throws(()=>beforeNotables68File(bad,file),assert.AssertionError,file);
   for(const strict of [false,true])assert.throws(()=>rewindAnnualReviewFile(bad,file,strict),assert.AssertionError,file);
  }
 }
});

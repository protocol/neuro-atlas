import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import React, {act, useState} from 'react';
import {PublicationCharts} from '../src/components/publication-charts.tsx';
import * as Source from '../src/components/publication-source-provider.tsx';
import {PUBLICATION_ANCHORS, PUBLICATION_GROWTH_GROUPS} from '../src/lib/publication-data.ts';
import {syntheticPublicationEndpointSnapshot,syntheticMatchedGrowth} from './fixtures/publication-synthetic.mjs';
import {mount, settle} from './modal-helpers.mjs';

const hash=snapshot=>createHash('sha256').update(JSON.stringify(snapshot,null,2)+'\n').digest('hex');
const options={now:()=>new Date('2026-11-07T09:00:00Z')};
const snapshot=()=>{const s=syntheticPublicationEndpointSnapshot();s.source.testOnly=false;s.matchedGrowth=syntheticMatchedGrowth();return s;};
const response=(snapshot,revision)=>new Response(JSON.stringify({revision,snapshotSha256:hash(snapshot),snapshot}),{headers:{'Content-Type':'application/json'}});
const chart=(accepted,bundled)=>React.createElement(Source.PublicationSourceContext.Provider,{value:accepted},React.createElement(PublicationCharts,{snapshot:bundled}));
const download=()=>JSON.parse(decodeURIComponent(document.querySelector('dialog[open] a[download$="-source.json"]').getAttribute('href').split(',')[1]));

test('all four native source links identify the verified acquisition rendered by the mounted chart, without changing legacy fields',async()=>{
 const bundled=snapshot(),next=structuredClone(bundled),revision='b'.repeat(40);
 next.source.capturedAt='2026-11-07T08:00:00Z';next.source.sourceHash='e'.repeat(64);
 next.tables.nt_yearly.rows.find(row=>row[0]==='2025'&&row[1]==='Neurotech papers')[2]+=10;
 let calls=0;
 const accepted=await Source.loadNavigationPublication({},'/field-velocity',bundled,async()=>{calls++;return response(next,revision);},options);
 const tables=[['nt_yearly'],['nt_yearly',...PUBLICATION_GROWTH_GROUPS.map(group=>group.table)],['nt_talent_table'],['nt_talent_moves','nt_talent_endpoints']];
 for(const [index,anchor] of PUBLICATION_ANCHORS.entries()) {
  const cleanup=await mount(chart(accepted,bundled),'#'+anchor);
  try {
   await settle();
   const exported=download();
   assert.equal(exported.revision,revision,'native export must retain the accepted immutable feed revision');
   assert.equal(exported.snapshotSha256,hash(next),'hash identifies the full displayed acquisition, not a new latest fetch or the selected table subset');
   const legacy={...exported};delete legacy.revision;delete legacy.snapshotSha256;
   assert.deepEqual(legacy,{chart:anchor,snapshotSchemaVersion:next.schemaVersion,source:next.source,tables:Object.fromEntries(tables[index].map(name=>[name,next.tables[name]])),audit:next.audit,...(index===1?{matchedGrowth:next.matchedGrowth}:{})});
   if(index===0)assert.equal(Number(document.querySelector('dialog[open] circle[data-year="2025"]').dataset.value),next.tables.nt_yearly.rows.find(row=>row[0]==='2025'&&row[1]==='Neurotech papers')[2]);
  }finally{await cleanup();}
 }
 assert.equal(calls,1,'downloads use the accepted snapshot; no click-time latest lookup');
});

test('a mounted document retains its export identity when another document gets a newer release or an invalid feed is rejected',async()=>{
 const bundled=snapshot(),next=structuredClone(bundled),newer=structuredClone(bundled);
 next.source.capturedAt='2026-11-07T07:00:00Z';newer.source.capturedAt='2026-11-07T08:00:00Z';
 const documentKey={};
 const accepted=await Source.loadNavigationPublication(documentKey,'/first',bundled,async()=>response(next,'b'.repeat(40)),options);
 const cleanup=await mount(chart(accepted,bundled),'#publication-output');
 try {
  const before=download();
  await Source.loadNavigationPublication({},'/other-document',bundled,async()=>response(newer,'c'.repeat(40)),options);
  assert.deepEqual(download(),before,'another document must not rewrite the mounted download');
  const invalid={revision:'d'.repeat(40),snapshotSha256:'0'.repeat(64),snapshot:newer};
  const retained=await Source.loadNavigationPublication(documentKey,'/rejected',bundled,async()=>new Response(JSON.stringify(invalid),{headers:{'Content-Type':'application/json'}}),options);
  assert.equal(retained,accepted);
  assert.deepEqual(download(),before,'a rejected envelope must not relabel last-good provenance');
 }finally{await cleanup();}
});

test('bundled fallback downloads have a reproducible full-snapshot hash without a fabricated feed commit',async()=>{
 const bundled=JSON.parse(readFileSync('src/data/publications/publication-charts.snapshot.json','utf8'));
 const cleanup=await mount(React.createElement(PublicationCharts,{snapshot:bundled}),'#publication-output');
 try {
  await settle();
  const exported=download();
  assert.equal(exported.revision,'bundled');
  assert.equal(exported.snapshotSha256,hash(bundled));
  assert.deepEqual(exported.source,bundled.source);
  assert.deepEqual(exported.tables.nt_yearly,bundled.tables.nt_yearly);
 }finally{await cleanup();}
});

test('replacing a mounted local snapshot never exposes the previous hash while the new hash is pending',async()=>{
 const first=snapshot(),second=structuredClone(first);
 second.source.sourceHash='e'.repeat(64);
 second.tables.nt_yearly.rows.find(row=>row[0]==='2025'&&row[1]==='Neurotech papers')[2]+=10;
 let replace;
 function Harness(){const [value,setValue]=useState(first);replace=setValue;return chart(value,first);}
 const cleanup=await mount(React.createElement(Harness),'#publication-output');
 try {
  await settle();assert.equal(download().snapshotSha256,hash(first));assert.equal(download().revision,null);
  await act(async()=>replace(second));
  const link=document.querySelector('dialog[open] a[download$="-source.json"]');
  if(link.hasAttribute('href'))assert.equal(download().snapshotSha256,hash(second));
  await settle();assert.equal(download().snapshotSha256,hash(second));
  assert.deepEqual(download().tables.nt_yearly,second.tables.nt_yearly);
 }finally{await cleanup();}
});

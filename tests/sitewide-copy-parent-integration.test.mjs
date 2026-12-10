import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {sha256,restoreReviewedFile} from '../scripts/qa/build-reviewed-delta.mjs';
import {METRIC_CHART_EVIDENCE} from '../src/data/metric-chart-visibility.ts';
import {beforeNeuronReferences} from './helpers/neuron-reference-baseline.mjs';
import {currentNeuronFileHash} from './helpers/neuron-reference-current.mjs';
import {CORTEC_DATE_DELTA,currentCorTecDateFileHash,projectCurrentCorTecDate} from './helpers/cortec-date-current.mjs';
import {PR144_CURRENT_MAIN_INTEGRATION,PUBLICATION_COPY_MAIN_DELTA,PR144_NEURON_MAIN_INTEGRATION,PR144_COPY_RUNTIME_DELTA,currentPublicationCopyHash,restorePr144Integration,restoreBeforePublicationCopyMain,restoreCopyRuntimeSource} from './helpers/pr144-main-integration.mjs';
import {SITEWIDE_COPY_DELTA,restoreCopyMainFile} from './helpers/sitewide-copy-baseline.mjs';
import {LEADERSHIP_CORRECTION,beforeLeadershipCorrection} from './helpers/notables-63-leadership-baseline.mjs';
import {projectCurrentKaonFile} from './helpers/kaon-milestone-current.mjs';

const root=new URL('../',import.meta.url);
const read=path=>readFileSync(new URL(path,root),'utf8');
const lock=JSON.parse(read('tests/fixtures/financing-copy-current-revision-20261125.json'));
const mainHash=path=>currentPublicationCopyHash(path,currentCorTecDateFileHash(path,currentNeuronFileHash(path,lock.files[path])));
function assertRaw(text,path) {
 const edge=PR144_CURRENT_MAIN_INTEGRATION.files.find(file=>file.path===path);
 if(edge)assert.equal(edge.beforeSha256,mainHash(path));
 const runtime=PR144_COPY_RUNTIME_DELTA.files.find(file=>file.path===path);
 if(runtime)assert.equal(runtime.beforeSha256,edge?.afterSha256??mainHash(path));
 const raw=path==='src/data/methodology-sources.json'?restorePr144Integration(text,path):text;
 assert.equal(sha256(raw),runtime?.afterSha256??edge?.afterSha256??mainHash(path));
}
const altered=value=>typeof value==='number'?value+1:typeof value==='boolean'?!value:value===null?'UNREVIEWED':value+' UNREVIEWED';
function exactJsonSerializer(value,text) {
 const newline=text.endsWith('\n')?'\n':'';
 const space=[0,2,4,'\t'].find(indent=>JSON.stringify(value,null,indent)+newline===text);
 assert.notEqual(space,undefined,'Mutation probes require the actual accepted JSON formatting');
 return data=>JSON.stringify(data,null,space)+newline;
}

test('every Nov30 PR/code and publication-provenance allowance checks exact lines and inventory before historical projection',()=>{
 for(const [fixture,restore,input] of [
  [PR144_COPY_RUNTIME_DELTA,restoreCopyRuntimeSource,file=>read(file.path)],
  [PR144_CURRENT_MAIN_INTEGRATION,(text,path)=>restorePr144Integration(text,path),file=>read(file.path)],
  [PR144_NEURON_MAIN_INTEGRATION,(text,path)=>restorePr144Integration(text,path),file=>read(file.path)],
  [PUBLICATION_COPY_MAIN_DELTA,restoreBeforePublicationCopyMain,file=>restorePr144Integration(read(file.path),file.path)],
 ])for(const file of fixture.files) {
  const raw=input(file);
  const current=[PR144_CURRENT_MAIN_INTEGRATION,PR144_NEURON_MAIN_INTEGRATION].includes(fixture)?restoreCopyRuntimeSource(raw,file.path):raw;
  const project=[PR144_CURRENT_MAIN_INTEGRATION,PR144_NEURON_MAIN_INTEGRATION].includes(fixture)?(text,path)=>restoreReviewedFile(text,fixture,path):restore;
  const lines=current.split('\n');
  assert.equal(sha256(current),file.afterSha256,file.path+': independently composed raw endpoint');
  assert.equal(sha256(project(current,file.path)),file.beforeSha256,file.path+': exact main predecessor');
  const change=file.delta.changes[0];
  assert.equal(lines.length,change.afterLength,file.path+': reviewed line count');
  for(const edit of change.edits) {
   assert.deepEqual(lines.slice(edit.afterIndex,edit.afterIndex+edit.after.length),edit.after,file.path+': every accepted line');
   for(let index=0;index<edit.after.length;index++) {
    const mutated=[...lines];mutated[edit.afterIndex+index]+=' /* UNREVIEWED */';
    assert.throws(()=>project(mutated.join('\n'),file.path),file.path+': an altered accepted line cannot disappear');
   }
  }
  assert.throws(()=>project(current+'// UNREVIEWED\n',file.path),file.path+': missing/extra inventory cannot be ignored');
 }
});

test('accepted financing, CorTec and anatomical source fields remain raw-locked before any historical normalization',()=>{
 const cases=[
  ['src/data/funding-index.json',data=>{data.summary.observedCapitalUsdM+=1;}],
  ['src/data/funding-index.json',data=>{data.rounds[0].sourceUrl='https://unreviewed.invalid/round';}],
  ['src/data/methodology-sources.json',data=>{data.studies.find(row=>row[0].includes('PMC1564115'))[1]+=' UNREVIEWED';}],
  ['src/data/methodology-sources.json',data=>{data.studies.find(row=>row[0].includes('PMC1567708'))[0]='https://unreviewed.invalid/mouse';}],
  ['src/data/methodology-sources.json',data=>{data.disclosures.find(row=>row[0]==='https://cordis.europa.eu/project/id/190118958')[1]+=' UNREVIEWED';}],
  ['src/data/methodology-sources.json',data=>{data.disclosures.find(row=>row[0].includes('000193459823000003'))[0]='https://unreviewed.invalid/financing';}],
  ['src/data/methodology-sources.json',data=>{data.studies.push(structuredClone(data.studies[0]));}],
 ];
 for(const [path,mutate] of cases) {
  const current=projectCurrentKaonFile(read(path),path),data=JSON.parse(current);
  assertRaw(current,path);
  const serialize=exactJsonSerializer(data,current);
  assert.equal(sha256(serialize(data)),sha256(current),path+': mutation keeps the accepted formatting, so rejection is not vacuous');
  mutate(data);const mutated=serialize(data);
  assert.notEqual(mutated,current,path+': mutation changed a present field');
  assert.throws(()=>assertRaw(mutated,path),path+': raw scientific/source corruption is rejected');
  if(SITEWIDE_COPY_DELTA.files.some(file=>file.path===path)) {
   const historic=SITEWIDE_COPY_DELTA.files.find(file=>file.path===path);
   assert.throws(()=>assert.equal(sha256(restoreCopyMainFile(mutated,path)),historic.afterSha256),path+': corruption cannot be hidden by historical layers');
  }
 }
});

test('every approved CorTec row field and catalogue label is exact, once, and in order before date normalization',()=>{
 for(const path of ['src/data/milestones.json','src/data/methodology-sources.json']) {
  const raw=projectCurrentKaonFile(read(path),path);
  // Exercise CorTec's original positional and field locks at its accepted
  // checkpoint. The only later removal is independently verified on raw data.
  const checkpoint=beforeLeadershipCorrection(raw,path);
  const current=JSON.parse(checkpoint);
  const edge=CORTEC_DATE_DELTA.files.find(file=>file.path===path);
  const change=edge.delta.changes[0],edit=change.edits[0];
  const rows=path.endsWith('methodology-sources.json')?current.disclosures:current;
  // Retain the original CorTec checkpoint and exact positional mutation checks;
  // the separately frozen #67 delta appends three events / five disclosure links.
  const notables67Appends=path.endsWith('methodology-sources.json')?5:3;
  if (checkpoint!==raw) {
   const removed=LEADERSHIP_CORRECTION.files.find(file=>file.path===path).delta.changes[0].edits[0];
   assert.ok(removed.beforeIndex<edit.afterIndex);
   const actual=JSON.parse(raw);
   assert.equal(actual.length,change.afterLength+notables67Appends-1);
   assert.deepEqual(actual.slice(edit.afterIndex-1,edit.afterIndex-1+edit.after.length),edit.after,path+': exact CorTec fields and position after the single earlier removal');
  }
  assert.equal(rows.length,change.afterLength+notables67Appends,path+': accepted record count plus exact Notables 67 appends');
  assert.deepEqual(rows.slice(edit.afterIndex,edit.afterIndex+edit.after.length),edit.after,path+': all approved fields/rows');
  const before=projectCurrentCorTecDate(current,path);
  const projected=path.endsWith('methodology-sources.json')?before.disclosures:before;
  assert.equal(projected.length,change.beforeLength+notables67Appends,path+': exact predecessor count plus exact Notables 67 appends');
  assert.deepEqual(projected.slice(edit.beforeIndex,edit.beforeIndex+edit.before.length),edit.before);
  for(let row=0;row<edit.after.length;row++)for(const key of Object.keys(edit.after[row])) {
   const mutated=structuredClone(current),target=path.endsWith('methodology-sources.json')?mutated.disclosures:mutated;
   target[edit.afterIndex+row][key]=altered(target[edit.afterIndex+row][key]);
   assert.throws(()=>projectCurrentCorTecDate(mutated,path),path+': changed approved row field '+key);
  }
  for(const mutation of ['missing','duplicate','reordered']) {
   const mutated=structuredClone(current),target=path.endsWith('methodology-sources.json')?mutated.disclosures:mutated;
   if(mutation==='missing')target.splice(edit.afterIndex,1);
   if(mutation==='duplicate')target.splice(edit.afterIndex,0,structuredClone(target[edit.afterIndex]));
   if(mutation==='reordered')[target[edit.afterIndex-1],target[edit.afterIndex]]=[target[edit.afterIndex],target[edit.afterIndex-1]];
   assert.throws(()=>projectCurrentCorTecDate(mutated,path),path+': '+mutation+' row cannot disappear');
  }
 }
});

test('all three anatomical references retain every approved scientific/source field and exact inventory before historical removal',()=>{
 const title='Largest published connectomes by neuron count';
 // Locate the existing plot by identity rather than inventing a new source fixture.
 const entry=Object.entries(METRIC_CHART_EVIDENCE).find(([,value])=>value.plots.some(plot=>plot.id==='largest-connectome-neurons'));
 assert.ok(entry,title);
 const references=entry[1].plots.find(plot=>plot.id==='largest-connectome-neurons').horizontalReferences;
 assert.equal(references.length,3);
 beforeNeuronReferences(METRIC_CHART_EVIDENCE);
 for(let index=0;index<references.length;index++)for(const key of Object.keys(references[index])) {
  const mutated=structuredClone(METRIC_CHART_EVIDENCE);
  const target=mutated[entry[0]].plots.find(plot=>plot.id==='largest-connectome-neurons').horizontalReferences;
  target[index][key]=altered(target[index][key]);
  assert.throws(()=>beforeNeuronReferences(mutated),'Changed anatomical '+index+'/'+key+' must fail before removal');
 }
 for(const mutation of ['missing','duplicate','reordered']) {
  const mutated=structuredClone(METRIC_CHART_EVIDENCE);
  const target=mutated[entry[0]].plots.find(plot=>plot.id==='largest-connectome-neurons').horizontalReferences;
  if(mutation==='missing')target.pop();
  if(mutation==='duplicate')target.push(structuredClone(target[0]));
  if(mutation==='reordered')target.reverse();
  assert.throws(()=>beforeNeuronReferences(mutated),mutation+' anatomical reference cannot disappear');
 }
});

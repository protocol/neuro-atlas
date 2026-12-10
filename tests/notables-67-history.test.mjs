import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sha256 } from '../scripts/qa/build-reviewed-delta.mjs';
import { beforeNotables67File, NOTABLES_67_DELTA } from './helpers/notables-67-baseline.mjs';
import { beforeLeadershipCorrection } from './helpers/notables-63-leadership-baseline.mjs';
import { beforeKaonMilestoneFile } from './helpers/kaon-milestone-baseline.mjs';
const read = file => readFileSync(new URL('../'+file,import.meta.url),'utf8');
const encode = (value,entry) => entry.encoding==='json' ? JSON.stringify(value,null,entry.afterFormat.space)+(entry.afterFormat.finalNewline?'\n':'') : value.join('\n');

test('only exact Notables 67 records are reversed before archived goldens; every earlier byte remains frozen', () => {
  for(const entry of NOTABLES_67_DELTA.files) {
    const raw=read(entry.path);const before=beforeNotables67File(raw,entry.path);
    assert.equal(sha256(before),entry.beforeSha256);
    assert.equal(beforeNotables67File(before,entry.path),before,'Older checkpoints need no Notables 67 inverse');
    const reviewed=beforeLeadershipCorrection(beforeKaonMilestoneFile(raw,entry.path),entry.path);
    const value=entry.encoding==='json'?JSON.parse(reviewed):reviewed.split('\n');
    for(const change of entry.delta.changes) {
      if(!change.edits) continue;
      for(const edit of change.edits) {
        const changed=structuredClone(value);let target=changed;for(const k of change.path)target=target[k];
        const index=edit.afterIndex;
        const row=target[index];
        if(typeof row==='object') { if(Array.isArray(row))row[1]+=' UNREVIEWED';else row.note+=' UNREVIEWED'; }
        else target[index]+=' UNREVIEWED';
        assert.throws(()=>beforeNotables67File(encode(changed,entry),entry.path),assert.AssertionError,'Altered reviewed additions cannot disappear');
      }
    }
    const unknown=structuredClone(value);
    if(Array.isArray(unknown)) { if(typeof unknown[0]==='string')unknown[0]+=' UNREVIEWED';else unknown[0].unreviewed=true; }
    else unknown.unreviewed=true;
    assert.notEqual(sha256(beforeNotables67File(encode(unknown,entry),entry.path)),entry.beforeSha256,'Unlisted changes reach the original hash gate');
  }
  assert.equal(beforeNotables67File('untouched','src/data/funding-index.json'),'untouched');
  assert.equal(beforeNotables67File('untouched','src/app/layout.tsx'),'untouched');
});

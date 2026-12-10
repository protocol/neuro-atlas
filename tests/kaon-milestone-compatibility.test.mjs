import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { sha256 } from '../scripts/qa/build-reviewed-delta.mjs';
import { applyReviewedDelta } from '../scripts/qa/reviewed-delta.mjs';
import { parseCsv } from '../scripts/lib/funding-index.mjs';
import { beforeKaonMilestoneFile, rewindKaonIfPresent } from './helpers/kaon-milestone-baseline.mjs';
import { projectCurrentKaonFile, projectCurrentKaonRows } from './helpers/kaon-milestone-current.mjs';
import { KAON_MILESTONE_DELTA, validateKaonMilestoneDelta } from './helpers/kaon-milestone-delta.mjs';

import { rewindKaonPresentation } from './helpers/kaon-presentation-delta.mjs';

const read = file => rewindKaonPresentation(readFileSync(new URL('../' + file, import.meta.url), 'utf8'), file, true);
const parse = (entry, text) => entry.encoding === 'json' ? JSON.parse(text) : text.split('\n');
const encode = (entry, value) => entry.encoding === 'json'
  ? JSON.stringify(value, null, entry.afterFormat.space) + (entry.afterFormat.finalNewline ? '\n' : '')
  : value.join('\n');
const array = (entry, value) => entry.delta.changes[0].path.reduce((root, key) => root[key], value);
const asRows = (entry, text) => entry.encoding === 'json' ? JSON.parse(text) : parseCsv(text);

test('only the pinned Kaon launch and display identity rewind to the exact pre-Kaon bytes', () => {
  for (const entry of KAON_MILESTONE_DELTA.files) {
    const raw = read(entry.path);
    const before = beforeKaonMilestoneFile(raw, entry.path);
    assert.equal(sha256(raw), entry.afterSha256, entry.path);
    assert.equal(sha256(before), entry.beforeSha256, entry.path);
    assert.equal(encode(entry, applyReviewedDelta(parse(entry, before), entry.delta)), raw);
    assert.equal(projectCurrentKaonFile(raw, entry.path), before);
    assert.equal(rewindKaonIfPresent(before, entry.path), before, 'Archived inputs remain on their own historical edge');
    assert.throws(() => beforeKaonMilestoneFile(before, entry.path), assert.AssertionError);
    assert.throws(() => projectCurrentKaonFile(before, entry.path), assert.AssertionError);
  }
  const unchanged = 'untouched';
  for (const step of [beforeKaonMilestoneFile, rewindKaonIfPresent, projectCurrentKaonFile]) {
    assert.equal(step(unchanged, 'src/data/funding-index.json'), unchanged);
  }
  const fixture = read('tests/fixtures/kaon-milestone-delta-20261209.json');
  const forged = JSON.parse(fixture);
  forged.files[0].afterSha256 = 'a'.repeat(64);
  assert.throws(() => validateKaonMilestoneDelta(JSON.stringify(forged)), assert.AssertionError);
});

test('Kaon deletion, duplication, movement and alterations cannot be projected away', t => {
  let controls = 0;
  for (const entry of KAON_MILESTONE_DELTA.files) {
    const raw = read(entry.path);
    const value = parse(entry, raw);
    for (const edit of entry.delta.changes[0].edits) {
      const index = edit.afterIndex;
      const original = array(entry, value)[index];
      const other = entry.encoding === 'lines' ? index - 1 : 0;
      const mutations = [
        rows => { rows.splice(index, 1); },
        rows => { rows.splice(index, 0, structuredClone(original)); },
        rows => { rows[other] = structuredClone(original); },
        rows => { [rows[other], rows[index]] = [rows[index], rows[other]]; },
      ];
      if (typeof original === 'string') {
        for (const [i, cell] of original.split(',').entries()) {
          mutations.push(rows => { const cells = original.split(','); cells[i] = cell + ' UNREVIEWED'; rows[index] = cells.join(','); });
        }
      } else {
        for (const field of Object.keys(original)) {
          mutations.push(rows => { rows[index][field] = 'UNREVIEWED'; });
          mutations.push(rows => { if (Array.isArray(original)) rows[index].splice(Number(field), 1); else delete rows[index][field]; });
        }
        mutations.push(rows => { if (Array.isArray(original)) rows[index].push('UNREVIEWED'); else rows[index].extra = true; });
      }
      for (const mutate of mutations) {
        const changed = structuredClone(value);
        mutate(array(entry, changed));
        const text = encode(entry, changed);
        assert.throws(() => beforeKaonMilestoneFile(text, entry.path), assert.AssertionError, entry.path);
        assert.throws(() => projectCurrentKaonFile(text, entry.path), assert.AssertionError, entry.path);
        assert.throws(() => projectCurrentKaonRows(asRows(entry, text), entry.path), assert.AssertionError, entry.path);
        controls++;
      }
    }
  }
  t.diagnostic(JSON.stringify({ exactKaonMutationControls: controls }));
});

test('historical and parsed current projections retain unrelated mutations without mutating inputs', () => {
  for (const entry of KAON_MILESTONE_DELTA.files) {
    const raw = read(entry.path), value = parse(entry, raw);
    const prior = beforeKaonMilestoneFile(raw, entry.path);
    const rows = array(entry, value);
    if (entry.encoding === 'lines') rows[1] = rows[1].replace(/^[^,]+/, 'Unreviewed company');
    else if (Array.isArray(value)) rows[0].unreviewed = true;
    else rows[0][1] += ' UNREVIEWED';
    const edited = encode(entry, value);
    assert.notEqual(beforeKaonMilestoneFile(edited, entry.path), prior);
    if (entry.encoding === 'json') assert.throws(() => beforeKaonMilestoneFile(raw + ' ', entry.path), /unreviewed JSON formatting/);
    assert.throws(() => projectCurrentKaonFile(edited, entry.path), assert.AssertionError);
    const current = asRows(entry, edited), copy = structuredClone(current);
    assert.notDeepEqual(projectCurrentKaonRows(current, entry.path), asRows(entry, prior));
    assert.deepEqual(current, copy);
    assert.deepEqual(projectCurrentKaonRows(asRows(entry, raw), entry.path), asRows(entry, prior));
  }
});

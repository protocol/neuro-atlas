import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sha256, restoreReviewedFile } from '../scripts/qa/build-reviewed-delta.mjs';
import { applyReviewedDelta } from '../scripts/qa/reviewed-delta.mjs';
import { isDeepStrictEqual } from 'node:util';
import { projectCurrentKaonFile } from './helpers/kaon-milestone-current.mjs';
import { restoreBeforeContinuousMilestonesFile } from './helpers/continuous-milestones-revision.mjs';
const current = await import('./helpers/cortec-date-current.mjs').catch(error => {
  if (error.code === 'ERR_MODULE_NOT_FOUND') return {};
  throw error;
});
const read = file => {
  const live = readFileSync(new URL('../' + file, import.meta.url), 'utf8');
  return projectCurrentKaonFile(restoreBeforeContinuousMilestonesFile(live, file), file);
};

test('CorTec extends only exact pre-correction hashes; immutable old endpoints cannot be replaced by regenerated allowances', () => {
  assert.equal(typeof current.currentCorTecDateFileHash, 'function', 'An independently pinned current-only CorTec acceptance is required');
  const lock = JSON.parse(read('tests/fixtures/financing-copy-current-revision-20261125.json'));
  assert.equal(Object.keys(lock.files).length, 53);
  for (const file of current.CORTEC_DATE_DELTA.files) {
    assert.equal(current.currentCorTecDateFileHash(file.path, file.beforeSha256), file.afterSha256);
    assert.equal(sha256(read(file.path)), file.afterSha256);
    assert.equal(current.currentCorTecDateFileHash(file.path, 'a'.repeat(64)), 'a'.repeat(64), 'A forged old hash cannot gain approval');
  }
  assert.equal(current.currentCorTecDateFileHash('src/data/funding-index.json', 'a'.repeat(64)), 'a'.repeat(64));
});

const history = await import('./helpers/cortec-date-baseline.mjs').catch(error => {
  if (error.code === 'ERR_MODULE_NOT_FOUND') return {};
  throw error;
});
const encode = (entry, value, format = entry.afterFormat) => entry.encoding === 'json'
  ? JSON.stringify(value, null, format.space) + (format.finalNewline ? '\n' : '') : value.join('\n');
const parse = (entry, text) => entry.encoding === 'json' ? JSON.parse(text) : text.split('\n');

test('the exact CorTec inverse reconstructs every original byte and deterministic forward endpoint without replacing a JSON root', () => {
  assert.equal(typeof history.restoreBeforeCorTecDateFile, 'function', 'Historical readers need a separate, exact CorTec inverse');
  for (const entry of current.CORTEC_DATE_DELTA.files) {
    const raw = read(entry.path);
    const before = history.restoreBeforeCorTecDateFile(raw, entry.path);
    assert.equal(sha256(before), entry.beforeSha256, entry.path + ': unchanged historical endpoint');
    assert.equal(encode(entry, applyReviewedDelta(parse(entry, before), entry.delta)), raw, entry.path + ': deterministic current bytes');
    assert.equal(restoreReviewedFile(raw, current.CORTEC_DATE_DELTA, entry.path), before);
    assert.throws(() => history.restoreBeforeCorTecDateFile(before, entry.path), assert.AssertionError, 'No wrong-checkpoint or double inverse');
    for (const change of entry.delta.changes) if (entry.encoding === 'json') assert.ok(change.path.length || change.edits, 'No JSON root-value exemption');
  }
  assert.equal(history.restoreBeforeCorTecDateFile('untouched', 'src/data/funding-index.json'), 'untouched');
});

test('current conservation projects only the exact reviewed CorTec row, retaining all unrelated data and order', () => {
  assert.equal(typeof current.projectCurrentCorTecDate, 'function', 'Current conservation needs a raw-only exact field projection');
  for (const entry of current.CORTEC_DATE_DELTA.files.filter(entry => entry.path.endsWith('.json'))) {
    const raw = JSON.parse(read(entry.path)), copy = structuredClone(raw);
    const projected = current.projectCurrentCorTecDate(raw, entry.path);
    assert.equal(sha256(encode(entry, projected, entry.beforeFormat)), entry.beforeSha256, 'The exact old data values, never a widened exemption');
    assert.deepEqual(raw, copy, 'Projection cannot mutate application data');
    const edited = structuredClone(raw);
    if (Array.isArray(edited)) edited[0].unreviewed = true;
    else edited.disclosures[0][1] += ' UNREVIEWED';
    assert.notDeepEqual(current.projectCurrentCorTecDate(edited, entry.path), projected, 'Unrelated changes survive');
    const changed = structuredClone(raw);
    const rows = Array.isArray(changed) ? changed : changed.disclosures;
    const index = Array.isArray(changed) ? 121 : 266;
    if (Array.isArray(changed)) rows[index].date = '2023-04-07';
    else rows[index][1] += ' UNREVIEWED';
    assert.throws(() => current.projectCurrentCorTecDate(changed, entry.path), assert.AssertionError, 'The projected record must match every reviewed field');
    assert.throws(() => current.projectCurrentCorTecDate(projected, entry.path), assert.AssertionError, 'Only current, never already-projected input');
  }
});

test('a regenerated CorTec allowance cannot expand the independently reviewed delta', () => {
  assert.equal(typeof current.validateCorTecDateDelta, 'function', 'The new allowance needs its own immutable digest gate');
  const text = read('tests/fixtures/cortec-grant-date-delta-20261130.json');
  assert.deepEqual(current.validateCorTecDateDelta(text), current.CORTEC_DATE_DELTA);
  for (const mutate of [
    value => { value.baselineSha = 'a'.repeat(40); },
    value => { value.files.pop(); },
    value => { value.files.push(structuredClone(value.files[0])); },
    value => { value.files[0].beforeSha256 = 'a'.repeat(64); },
    value => { value.files[0].afterSha256 = 'a'.repeat(64); },
    value => { value.files[1].delta.changes[0].edits[0].after[0].amountUsdM = 2.5; },
    value => { value.files[1].delta.changes[0].edits[0].after[0].date = '2024-12-31'; },
    value => { value.files[1].delta.changes = [{path: [], before: {exists: true, value: []}, after: {exists: true, value: []}}]; },
    value => { value.unreviewed = true; },
  ]) {
    const forged = JSON.parse(text); mutate(forged);
    assert.throws(() => current.validateCorTecDateDelta(JSON.stringify(forged)), /Exact reviewed CorTec signing-date correction/, 'Regeneration is not approval: ' + mutate.toString());
  }
});

const at = (value, keys) => keys.reduce((parent, key) => parent[key], value);
test('every new reviewed CorTec field, CSV cell, catalog label and historical-shelf source line rejects tampering', t => {
  let controls = 0;
  for (const entry of current.CORTEC_DATE_DELTA.files) {
    const raw = parse(entry, read(entry.path));
    const rejects = (mutate, label) => {
      const value = structuredClone(raw); mutate(value);
      assert.throws(() => history.restoreBeforeCorTecDateFile(encode(entry, value), entry.path), assert.AssertionError, entry.path + ': ' + label);
      controls++;
    };
    for (const change of entry.delta.changes) for (const edit of change.edits) {
      const acceptedRows = at(raw, change.path);
      const indices = acceptedRows.flatMap((_, index) => isDeepStrictEqual(acceptedRows.slice(index,index+edit.after.length),edit.after) ? [index] : []);
      assert.equal(indices.length, 1, entry.path + ': find the exact current slice once before mutating it');
      const [index] = indices;
      rejects(value => { at(value, change.path).splice(index, 1); }, 'delete reviewed row/line');
      rejects(value => { at(value, change.path).splice(index, 0, structuredClone(edit.after[0])); }, 'duplicate reviewed row/line');
      const other = index === 0 ? 1 : 0;
      rejects(value => { const rows = at(value, change.path); [rows[index], rows[other]] = [rows[other], rows[index]]; }, 'move reviewed row/line');
      for (const [offset, row] of edit.after.entries()) {
        const position = index + offset;
        rejects(value => { at(value, change.path)[position] = 'UNREVIEWED'; }, 'alter entire reviewed row/line');
        if (row && typeof row === 'object') {
          for (const field of Object.keys(row)) {
            rejects(value => { at(value, change.path)[position][field] = 'UNREVIEWED'; }, 'alter field ' + field);
            rejects(value => { delete at(value, change.path)[position][field]; }, 'delete field ' + field);
          }
          rejects(value => { const target = at(value, change.path)[position]; if (Array.isArray(target)) target.push('UNREVIEWED'); else target.unreviewed = true; }, 'add field');
        } else if (entry.path.endsWith('.csv')) {
          let start = 0, quoted = false;
          for (let i = 0; i <= row.length; i++) {
            if (row[i] === '"') { if (quoted && row[i + 1] === '"') i++; else quoted = !quoted; }
            if (i === row.length || (!quoted && row[i] === ',')) {
              const left = start, right = i;
              rejects(value => { at(value, change.path)[position] = row.slice(0, left) + 'UNREVIEWED' + row.slice(right); }, 'alter each literal CSV cell');
              start = i + 1;
            }
          }
          rejects(value => { at(value, change.path)[position] += ',UNREVIEWED'; }, 'add CSV field');
        }
      }
    }
  }
  t.diagnostic(JSON.stringify({ exactCorTecMutationControls: controls }));
  assert.ok(controls > 0);
});

test('unlisted mutations survive the new inverse or reject; they cannot disappear into original full-file goldens', () => {
  for (const entry of current.CORTEC_DATE_DELTA.files) {
    const value = parse(entry, read(entry.path));
    if (entry.encoding === 'json') {
      if (Array.isArray(value)) value[0].unreviewed = true;
      else value.unreviewed = true;
    } else value[0] += ' UNREVIEWED';
    let restored;
    try { restored = history.restoreBeforeCorTecDateFile(encode(entry, value), entry.path); }
    catch (error) { assert.ok(error instanceof assert.AssertionError); continue; }
    assert.notEqual(sha256(restored), entry.beforeSha256, entry.path + ': original full-file golden rejects');
    if (entry.encoding === 'json') {
      const parsed = JSON.parse(restored);
      assert.equal(Array.isArray(parsed) ? parsed[0].unreviewed : parsed.unreviewed, true);
    } else assert.ok(restored.split('\n')[0].endsWith(' UNREVIEWED'));
  }
});

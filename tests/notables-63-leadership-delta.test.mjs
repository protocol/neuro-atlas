import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { sha256 } from '../scripts/qa/build-reviewed-delta.mjs';
import { applyReviewedDelta } from '../scripts/qa/reviewed-delta.mjs';
import { beforeLeadershipCorrection, LEADERSHIP_CORRECTION } from './helpers/notables-63-leadership-baseline.mjs';
import { projectCurrentKaonFile } from './helpers/kaon-milestone-current.mjs';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const formerSource = 'https://science.xyz/news/leadership-shahida/';
const canonical = 'data/market-memo-q1-2026/milestones.csv';
const generated = 'src/data/milestones.json';

for (const entry of LEADERSHIP_CORRECTION.files) {
  test(`Science leadership correction is exactly one removal: ${entry.path}`, () => {
    const raw = projectCurrentKaonFile(read(entry.path), entry.path);
    const previous = beforeLeadershipCorrection(raw, entry.path);
    const isJson = entry.encoding === 'json';
    const parse = text => isJson ? JSON.parse(text) : text.split('\n');
    const rows = parse(previous);
    const isTarget = row => isJson ? row.sourceUrl === formerSource : row.includes(formerSource);
    const removed = rows.filter(isTarget);
    assert.equal(LEADERSHIP_CORRECTION.baselineSha, 'bbe21f65123ef50b59a0f7c67fd10c06378cec7d');
    assert.deepEqual(LEADERSHIP_CORRECTION.files.map(file => file.path), [canonical, generated]);
    assert.equal(sha256(previous), entry.beforeSha256);
    assert.equal(sha256(raw), entry.afterSha256);
    assert.equal(removed.length, 1);
    assert.match(JSON.stringify(removed[0]), /science-corp.*leadership.*2026-09-17/);
    assert.deepEqual(parse(raw), rows.filter(row => !isTarget(row)));
    assert.deepEqual(applyReviewedDelta(rows, entry.delta), parse(raw));
    assert.equal(beforeLeadershipCorrection(previous, entry.path), previous, 'historic data with the original row is untouched');
    const altered = raw.replace('Neurosoft Bioelectronics', 'UNREVIEWED_CHANGE');
    assert.notEqual(altered, raw);
    assert.ok(beforeLeadershipCorrection(altered, entry.path).includes('UNREVIEWED_CHANGE'), 'Unlisted changes remain visible');
  });
}

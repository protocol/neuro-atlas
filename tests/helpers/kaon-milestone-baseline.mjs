import assert from 'node:assert/strict';
import { restoreReviewedFile } from '../../scripts/qa/build-reviewed-delta.mjs';
import { KAON_MILESTONE_DELTA, KAON_SOURCE, kaonEntry, kaonSources } from './kaon-milestone-delta.mjs';
import { rewindKaonPresentation } from './kaon-presentation-delta.mjs';

// Check exact position, array length and every reviewed value. Unrelated data
// stays in the output and is still checked by the older historical goldens.
export function beforeKaonMilestoneFile(text, file) {
  text = rewindKaonPresentation(text, file);
  const entry = kaonEntry(file);
  if (!entry) return text;
  for (const source of kaonSources(file)) assert.equal(text.split(source).length, 2, file + ': each reviewed source occurs once');
  if (entry.encoding === 'json') {
    const { space, finalNewline } = entry.afterFormat;
    const encoded = JSON.stringify(JSON.parse(text), null, space) + (finalNewline ? '\n' : '');
    assert.ok(encoded === text, file + ': refuse unreviewed JSON formatting or duplicate keys');
  }
  return restoreReviewedFile(text, KAON_MILESTONE_DELTA, file);
}

// The historical stack also receives earlier inputs (including mutation
// probes). Only select this edge by the exact issuer URL or Kaon identity;
// selection itself removes nothing, and the current endpoint is mandatory in
// the separate raw-only contract.
export function rewindKaonIfPresent(text, file) {
  if (!kaonEntry(file) || ![KAON_SOURCE, '\nKaon,', '"Kaon"', '"kaon"'].some(token => text.includes(token))) return rewindKaonPresentation(text, file);
  return beforeKaonMilestoneFile(text, file);
}

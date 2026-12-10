import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sha256, restoreReviewedFile, validateReviewedFilesFixture } from '../../scripts/qa/build-reviewed-delta.mjs';
import { beforeLeadershipCorrection } from './notables-63-leadership-baseline.mjs';
import { rewindKaonIfPresent } from './kaon-milestone-baseline.mjs';

// Historical-only exact inverse. No application/current-data reader imports this.
// The complete new delta is separately tested against its original Git bytes.
const text = readFileSync(new URL('../fixtures/notables-67-delta.json', import.meta.url), 'utf8');
assert.equal(sha256(text), '8b030a252df26feeca2d0bdf5635b8f93de1002a3068b5622d528a3153d17df2', 'Immutable reviewed Notables 67 delta');
export const NOTABLES_67_DELTA = validateReviewedFilesFixture(JSON.parse(text));
const sources = [
  'https://www.biospace.com/press-releases/axoft-unveils-meaningful-clinical-momentum-of-its-ultra-soft-fleuron-brain-computer-interface-probes',
  'https://paradromics.com/news/paradromics-advances-high-performance-ai-computing-for-brain-computer-interfaces-with-nvidia/',
  'https://neuralink.com/updates/neuralink-receives-fda-approval-to-launch-link-pivotal-study/',
];
export function beforeNotables67File(value, file) {
  const prior = rewindKaonIfPresent(value, file);
  if (!NOTABLES_67_DELTA.files.some(entry => entry.path === file) || !sources.some(source => prior.includes(source))) return prior;
  return restoreReviewedFile(beforeLeadershipCorrection(prior, file), NOTABLES_67_DELTA, file);
}

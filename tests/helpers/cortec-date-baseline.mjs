import { restoreReviewedFile } from '../../scripts/qa/build-reviewed-delta.mjs';
import { CORTEC_DATE_DELTA } from './cortec-date-current.mjs';
import { beforeNotables67File } from './notables-67-baseline.mjs';
import { MILESTONES_CLEANUP_DELTA } from './milestones-cleanup-current.mjs';

export const restoreBeforeMilestonesCleanupFile = (text, file) => restoreReviewedFile(text, MILESTONES_CLEANUP_DELTA, file);
export const restoreFromCorTecDateCheckpoint = (text, file) => restoreReviewedFile(beforeNotables67File(text, file), CORTEC_DATE_DELTA, file);

// Historical-only inverse, before the older neuron/financing/copy edges. Exact
// reviewed slices reject tampering; unlisted values survive to original goldens.
export const restoreBeforeCorTecDateFile = (text, file) => restoreFromCorTecDateCheckpoint(restoreBeforeMilestonesCleanupFile(text, file), file);

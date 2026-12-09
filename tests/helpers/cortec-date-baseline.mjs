import { restoreReviewedFile } from '../../scripts/qa/build-reviewed-delta.mjs';
import { CORTEC_DATE_DELTA } from './cortec-date-current.mjs';
import { beforeNotables67File } from './notables-67-baseline.mjs';

// Historical-only inverse, before the older neuron/financing/copy edges. Exact
// reviewed slices reject tampering; unlisted values survive to original goldens.
export const restoreBeforeCorTecDateFile = (text, file) => restoreReviewedFile(beforeNotables67File(text, file), CORTEC_DATE_DELTA, file);

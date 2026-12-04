import { readFileSync } from 'node:fs';
import { unstable_cache } from 'next/cache';
import FUNDING from '../data/funding-index.json';
import MILESTONES from '../data/milestones.json';
import { fetchCuratedRelease, fileSha256, type CuratedRelease } from './curated-data-reader';
import { failFast } from './field-velocity/page-cache';

function committedFileSha(read: () => string) {
  try {
    return fileSha256(read());
  } catch {
    console.warn('Committed curated file is not readable; the published pages are not used');
    return '';
  }
}

// Literal paths are traced into the server output.
const MILESTONES_BASE = committedFileSha(() => readFileSync(process.cwd() + '/src/data/milestones.json', 'utf8'));
const FUNDING_BASE = committedFileSha(() => readFileSync(process.cwd() + '/src/data/funding-index.json', 'utf8'));

export const CURATED_CACHE_KEYS = { milestones: ['curated-milestones-v2', MILESTONES_BASE], funding: ['curated-funding-v2', FUNDING_BASE] };
const cachedMilestones = unstable_cache(() => fetchCuratedRelease('milestones', MILESTONES, MILESTONES_BASE), CURATED_CACHE_KEYS.milestones, { revalidate: 3600 });
const cachedFunding = unstable_cache(() => fetchCuratedRelease('funding', FUNDING, FUNDING_BASE), CURATED_CACHE_KEYS.funding, { revalidate: 3600 });

export async function releaseOrCommitted<T>(load: () => Promise<CuratedRelease<T>>, committed: T, base: string): Promise<T> {
  try {
    const release = await load();
    return release.base === base ? release.value : committed;
  } catch {
    // Failed page or no data cache (outside the Next runtime): the committed file, uncached.
    return committed;
  }
}

const loadMilestones = failFast(cachedMilestones);
const loadFunding = failFast(cachedFunding);

export function getCuratedMilestones() {
  return releaseOrCommitted(loadMilestones, MILESTONES, MILESTONES_BASE);
}

export function getCuratedFunding() {
  return releaseOrCommitted(loadFunding, FUNDING, FUNDING_BASE);
}

import { unstable_cache } from 'next/cache';
import { failFast } from './page-cache';
import { fetchLatestPerformanceRelease, retainingPerformanceReader } from './performance-reader';
import { bundledPerformance, type PerformanceView } from './performance-view';

const cachedLatest = unstable_cache(() => fetchLatestPerformanceRelease(bundledPerformance), ['performance-latest-v2'], { revalidate: 3600 });
export const getPerformanceRelease = retainingPerformanceReader(failFast(cachedLatest), bundledPerformance);
export async function performanceLatestResponse(load: () => Promise<PerformanceView> = getPerformanceRelease) {
  return Response.json(await load(), { headers: { 'Cache-Control': 'private, no-store' } });
}

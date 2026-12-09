import { createHash } from 'node:crypto';
import { PERFORMANCE_FEED_PAGE, fetchFeedPage, warnOnReject, type PageFetch } from './artio-page-feed';
import { parsePerformanceText, performanceReleasedAt, type PerformanceView } from './performance-view';

export const PERFORMANCE_FEED_PATH = 'src/data/field-velocity/neurotech.snapshot.json';

export async function fetchPerformancePage(fetcher: PageFetch = fetch): Promise<PerformanceView> {
  const page = await fetchFeedPage(PERFORMANCE_FEED_PAGE, PERFORMANCE_FEED_PATH, fetcher);
  return warnOnReject(PERFORMANCE_FEED_PAGE, async () => {
    const feed = parsePerformanceText(page.text);
    return { feed, origin: 'page' as const, provenance: { sha256: createHash('sha256').update(page.text).digest('hex'), exportGeneratedAt: feed.generatedAt, source: feed.source } };
  });
}

/** Newest of the page and the committed snapshot, the page on a tie; a failed page throws so a cache keeps its earlier entry. */
export async function fetchLatestPerformanceRelease(committed: PerformanceView, fetcher: PageFetch = fetch): Promise<PerformanceView> {
  const page = await fetchPerformancePage(fetcher);
  return performanceReleasedAt(committed) > performanceReleasedAt(page) ? committed : page;
}

/** Never go back to an older release: a failed reload keeps the newest one seen. */
export function retainingPerformanceReader(load: () => Promise<PerformanceView>, fallback: PerformanceView) {
  let lastGood = fallback;
  return async () => {
    try {
      const next = await load();
      if (performanceReleasedAt(next) >= performanceReleasedAt(lastGood)) lastGood = next;
    } catch { /* Keep the previous complete release. */ }
    return lastGood;
  };
}

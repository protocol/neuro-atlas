import { z } from 'zod';
import SNAPSHOT from '../../data/field-velocity/neurotech.snapshot.json';
import PROVENANCE from '../../data/field-velocity/neurotech.snapshot.json.provenance.json';
import { parseFeed, type FieldVelocityFeed } from './schema';
import { selectPace, selectPerformance } from './performance';

export const MAX_PERFORMANCE_BYTES = 1024 * 1024;
export type PerformanceProvenance = { sha256: string; exportGeneratedAt: string; source: { repository: string }; providerCommit?: string };
export type PerformanceView = { feed: FieldVelocityFeed; provenance: PerformanceProvenance; origin: 'page' | 'committed' };

const provenance = z.object({ sha256: z.string().regex(/^[a-f0-9]{64}$/), exportGeneratedAt: z.string(), source: z.object({ repository: z.string().url() }).passthrough(), providerCommit: z.string().regex(/^[a-f0-9]{40}$/).optional() }).passthrough();

/** The same checks as the build-time sync script: the site's own schema, then both projections. */
export function checkedPerformance(value: unknown): FieldVelocityFeed {
  const feed = parseFeed(value);
  selectPerformance(feed);
  selectPace(feed);
  return feed;
}

export function parsePerformanceText(text: string): FieldVelocityFeed {
  if (new TextEncoder().encode(text).length > MAX_PERFORMANCE_BYTES) throw new Error('Export exceeds 1 MiB limit');
  return checkedPerformance(JSON.parse(text));
}

export const bundledPerformance: PerformanceView = { feed: checkedPerformance(SNAPSHOT), provenance: provenance.parse(PROVENANCE), origin: 'committed' };

export function parsePerformanceView(value: unknown): PerformanceView {
  const { feed, provenance: info, origin } = z.object({ feed: z.unknown(), provenance, origin: z.enum(['page', 'committed']) }).parse(value);
  return { feed: checkedPerformance(feed), provenance: info, origin };
}

export const performanceReleasedAt = (view: PerformanceView) => Date.parse(view.feed.generatedAt);

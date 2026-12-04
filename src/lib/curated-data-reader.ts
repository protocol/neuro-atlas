import { createHash } from 'node:crypto';
import { z } from 'zod';
import type COMMITTED_MILESTONES from '../data/milestones.json';
import type { FundingIndexData } from './funding-index';
import { fetchFeedFilesPage, warnOnReject, type PageFetch } from './field-velocity/artio-page-feed';

export type MilestoneRow = (typeof COMMITTED_MILESTONES)[number];

export type CuratedKind = 'milestones' | 'funding';
export const CURATED_PAGES: Record<CuratedKind, string> = { milestones: 'neuro-atlas-milestones-data', funding: 'neuro-atlas-funding-data' };
export const CURATED_PATHS: Record<CuratedKind, Record<'data' | 'build', string>> = {
  milestones: { data: 'src/data/milestones.json', build: 'feed/curated/milestones-build.json' },
  funding: { data: 'src/data/funding-index.json', build: 'feed/curated/funding-build.json' },
};
export const MAX_CURATED_PAGE_BYTES = 2_300_000;
const FUNDING_LISTS = ['companies', 'rounds', 'milestones', 'investors'] as const;
const hex = z.string().regex(/^[a-f0-9]{64}$/);
const build = z.object({
  schema: z.literal(1), feed: z.enum(['milestones', 'funding']), builtAt: z.string(),
  base: z.object({ repo: z.string(), sha: z.string().regex(/^[a-f0-9]{40}$/), commitDate: z.string(), fileSha256: hex, canonicalSha256: hex }).strict(),
  generator: z.object({ sha256: hex }).strict(), output: z.object({ fileSha256: hex, rows: z.number().int() }).strict(),
  patch: z.object({ id: z.string(), applied: z.number().int(), acceptedHash: z.string(), accepted: z.array(z.unknown()) }).strict(),
  tests: z.object({ gate: z.literal('pass'), failed: z.literal(0) }).passthrough(),
}).strict();

const sourceKind = z.enum(['primary', 'reporting']);
const fx = z.object({
  sourceUrl: z.string(), companySlug: z.string(), currency: z.string(), amountNativeM: z.number(), investmentDate: z.string().nullable(), announcedOn: z.string(),
  dateBasis: z.enum(['announcement_date', 'investment_date', 'event_date']), rateDate: z.string(), rateDateBasis: z.literal('previous_available_business_day').optional(),
  nativePerUsd: z.number(), rateSource: z.string(), rateSourceUrl: z.string(), reviewedOn: z.string(),
});
const milestoneRow = z.object({
  company: z.string(), slug: z.string(), activity: z.string(), stage: z.string(), amountUsdM: z.number().nullable(), date: z.string(), datePrecision: z.string(),
  dateBasis: z.string(), note: z.string(), sourceUrl: z.string(), logo: z.string().nullable(), scope: z.string(), fx: fx.optional(), capitalTreatment: z.string().optional(),
});
const fundingSchema: z.ZodType<FundingIndexData> = z.object({
  companies: z.array(z.object({
    slug: z.string(), name: z.string(), hq: z.string().optional(), modality: z.string(), interfaceDepth: z.string().optional(), indication: z.string(), website: z.string().optional(),
    websiteLabel: z.string().optional(), scope: z.string(), logo: z.string().optional(),
    founding: z.object({ year: z.number().nullable(), sourceUrl: z.string(), sourceKind: z.enum(['primary', 'reporting', '']), reviewedOn: z.string(), note: z.string() }).nullable().optional(),
  })),
  reportedTotals: z.array(z.object({ companySlug: z.string(), amountUsdM: z.number(), reportedOn: z.string(), sourceUrl: z.string(), sourceKind, scope: z.string(), reviewedOn: z.string(), note: z.string() })).optional(),
  portfolioDisclosures: z.array(z.object({
    investorName: z.string(), sourceInvestorName: z.string().optional(), sourceUrl: z.string(), reviewedOn: z.string(), sourceExcerpt: z.string().optional(), note: z.string().optional(),
    familyGrouping: z.object({ memberNames: z.array(z.string()), reviewedOn: z.string(), sourceUrls: z.array(z.string()), note: z.string() }).optional(),
    companies: z.array(z.object({ name: z.string(), website: z.string(), companySlug: z.string().optional(), matchSourceUrls: z.array(z.string()).optional(), matchNote: z.string().optional() })),
  })).optional(),
  rounds: z.array(z.object({
    companySlug: z.string(), announcedOn: z.string(), datePrecision: z.string().optional(), dateBasis: z.string().optional(), stage: z.string(), amountUsdM: z.number(),
    capitalTreatment: z.string().optional(), amountNativeM: z.number().nullable().optional(), fx: fx.optional(), currency: z.string().optional(), displayAmount: z.string().optional(),
    investors: z.array(z.string()).optional(),
    investorEvidence: z.array(z.object({ investorName: z.string(), sourceUrl: z.string(), sourceKind, reviewedOn: z.string(), sourceExcerpt: z.string() })).optional(),
    sourceUrl: z.string().optional(), note: z.string().optional(), sourceKind: sourceKind.optional(), reviewedOn: z.string().optional(),
  })),
  milestones: z.array(z.object({
    companySlug: z.string(), announcedOn: z.string(), datePrecision: z.string(), dateBasis: z.string().optional(),
    marker: z.enum(['BDD', 'CE', 'IDE', 'NMPA', 'Pivotal', 'Pivotal (planned)', 'TAP']), indication: z.string(), sourceUrl: z.string(), note: z.string(),
  })),
  investors: z.array(z.object({ name: z.string(), roundCount: z.number(), companyCount: z.number(), associatedCapitalUsdM: z.number() })),
  summary: z.object({ selectedCompanies: z.number(), indexedRounds: z.number(), regulatoryMilestones: z.number(), observedCapitalUsdM: z.number(), firstYear: z.number(), lastYear: z.number(), asOf: z.string(), excludedBelowThreshold: z.number() }),
  methodology: z.object({ thresholdUsdM: z.number(), scope: z.string(), coverage: z.string() }),
});
export type CuratedRelease<T> = { value: T; origin: 'page' | 'committed'; revision: string; base: string };

/** The build records the hash of the committed file's bytes; a hash of the bundled JSON value would differ, since the bundler rewrites float digits. */
export const fileSha256 = (text: string) => createHash('sha256').update(text).digest('hex');

export function parseMilestones(text: string): MilestoneRow[] {
  const value: unknown = JSON.parse(text);
  z.array(milestoneRow).min(1).parse(value);
  return value as MilestoneRow[];
}

export function parseFunding(text: string): FundingIndexData {
  const value: unknown = JSON.parse(text);
  fundingSchema.parse(value);
  return value as FundingIndexData;
}

export const countRows = (kind: CuratedKind, value: unknown) => kind === 'milestones'
  ? (value as unknown[]).length
  : FUNDING_LISTS.reduce((sum, key) => sum + (value as Record<string, unknown[]>)[key].length, 0);

function noRowLost(kind: CuratedKind, next: unknown, committed: unknown) {
  const pairs: [unknown[], unknown[]][] = kind === 'milestones'
    ? [[next as unknown[], committed as unknown[]]]
    : FUNDING_LISTS.map(key => [(next as Record<string, unknown[]>)[key], (committed as Record<string, unknown[]>)[key]]);
  if (pairs.some(([a, b]) => a.length < b.length)) throw new Error('The page holds fewer rows than the committed file');
}

/** `base` is the SHA-256 of the committed file. A page built on another file gives the committed file (never older data); any other failure throws, so a cache keeps its earlier entry. */
export async function fetchCuratedRelease<T>(kind: CuratedKind, committed: T, base: string, fetcher: PageFetch = fetch): Promise<CuratedRelease<T>> {
  const page = await fetchFeedFilesPage(CURATED_PAGES[kind], kind, CURATED_PATHS[kind], fetcher, MAX_CURATED_PAGE_BYTES);
  return warnOnReject(CURATED_PAGES[kind], async () => {
    const info = build.parse(JSON.parse(page.texts.build));
    if (info.feed !== kind || info.output.fileSha256 !== createHash('sha256').update(page.texts.data).digest('hex')) throw new Error('Build manifest does not match the data');
    if (info.base.fileSha256 !== base) {
      console.warn(`Artio page ${CURATED_PAGES[kind]} built on another committed file; using the committed file`);
      return { value: committed, origin: 'committed' as const, revision: 'committed', base };
    }
    const value = kind === 'milestones' ? parseMilestones(page.texts.data) : parseFunding(page.texts.data);
    if (info.output.rows !== countRows(kind, value)) throw new Error('Build manifest row count does not match the data');
    noRowLost(kind, value, committed);
    return { value: value as T, origin: 'page' as const, revision: page.revision, base };
  });
}

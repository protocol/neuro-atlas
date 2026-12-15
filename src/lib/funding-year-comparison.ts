import { countedCapital } from "./funding-capital.mjs";
import type { FundingIndexData, FundingRound } from "./funding-index";

type YearRecord = {
  companyName: string;
  companySlug: string;
  announcedOn: string;
  datePrecision: string;
  dateBasis: string;
  stage: string;
  amountUsdM: number;
  originalAmount?: string;
  sourceUrl: string;
};

export type FundingYear = { year: number; amountUsdM: number | null; records: YearRecord[] };
export type FundingYearComparison = {
  selected: FundingYear;
  previous: FundingYear;
  through: string | null;
  change: number | null;
};

function daysInMonth(year: number, month: number) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

// These exact additive index records have no allocation to a single year.
// Keep them in the lifetime index; their disclosure dates do not date the capital.
const annualTimingExclusions = new Set([
  "nia-therapeutics|https://www.sec.gov/Archives/edgar/data/1758725/000175872526000002/xslFormDX01/primary_doc.xml",
  "bci-sonics|https://www.zidonghua.com.cn/news/Finance/130707.html",
]);

function availableBy(record: FundingRound, month: number, day: number): boolean {
  const [year, recordMonth, recordDay] = record.announcedOn.split("-").map(Number);
  // A month/year-only record may use a first-of-period placeholder in the timeline.
  // Count it in a partial window only after the entire known period has elapsed.
  const latestMonth = record.datePrecision === "year" ? 12 : recordMonth;
  const latestDay = record.datePrecision === "day" ? recordDay : daysInMonth(year, latestMonth);
  return latestMonth < month || (latestMonth === month && latestDay <= day);
}

export function buildFundingYearComparisons(
  data: Pick<FundingIndexData, "companies" | "rounds">,
  today: string,
): FundingYearComparison[] {
  const [currentYear, currentMonth, currentDay] = today.split("-").map(Number);
  const companies = new Map(data.companies.map(({ slug, name }) => [slug, name]));
  const byYear = new Map<number, YearRecord[]>();

  for (const record of data.rounds) {
    const amount = countedCapital(record);
    const companyName = companies.get(record.companySlug);
    const { announcedOn, dateBasis, datePrecision, sourceUrl, stage } = record;
    if (!amount || !companyName || !sourceUrl || !dateBasis || !datePrecision) continue;
    if (!["event", "announcement", "reported"].includes(dateBasis) || !["year", "month", "day"].includes(datePrecision)) continue;
    if (annualTimingExclusions.has(`${record.companySlug}|${sourceUrl}`)) continue;
    const year = Number(announcedOn.slice(0, 4));
    if (!Number.isInteger(year) || year > currentYear) continue;
    const bucket = byYear.get(year) ?? [];
    const originalAmount = record.currency && record.currency !== "USD" ? record.displayAmount : undefined;
    bucket.push({ companyName, companySlug: record.companySlug, announcedOn, dateBasis, datePrecision, stage, amountUsdM: amount, originalAmount, sourceUrl });
    byYear.set(year, bucket);
  }

  if (byYear.size === 0) return [];
  const years = [...byYear.keys()];
  const first = Math.min(...years);
  const last = Math.max(...years);
  function summarize(year: number, month: number, day: number): FundingYear {
    const records = (byYear.get(year) ?? [])
      .filter((record) => availableBy(record, month, day))
      .sort((a, b) => b.announcedOn.localeCompare(a.announcedOn) || a.companyName.localeCompare(b.companyName));
    return { year, records, amountUsdM: records.length ? records.reduce((sum, record) => sum + record.amountUsdM, 0) : null };
  }

  return Array.from({ length: last - first + 1 }, (_, index) => {
    const year = last - index;
    const isCurrent = year === currentYear;
    const month = isCurrent ? currentMonth : 12;
    const day = isCurrent ? currentDay : 31;
    const selected = summarize(year, month, day);
    const previous = summarize(year - 1, month, Math.min(day, daysInMonth(year - 1, month)));
    return {
      selected,
      previous,
      through: isCurrent ? today : null,
      change: selected.amountUsdM !== null && previous.amountUsdM
        ? selected.amountUsdM / previous.amountUsdM - 1 : null,
    };
  });
}

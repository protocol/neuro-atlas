"use client";

import { useState } from "react";
import { formatCapital, formatFundingDate, formatFundingRecordDate } from "@/lib/funding-index";
import type { FundingYear, FundingYearComparison as Comparison } from "@/lib/funding-year-comparison";

const percent = new Intl.NumberFormat("en-US", { style: "percent", signDisplay: "exceptZero", maximumFractionDigits: 1 });
const shortDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

function YearTotal({ total, scale }: { total: FundingYear; scale: number }) {
  const { year, amountUsdM, records } = total;
  return (
    <div className="min-w-0 rounded-md border border-border bg-background p-3 sm:p-4">
      <dt className="text-sm font-medium text-muted">{year}</dt>
      <dd className="mt-1">
        <span className={amountUsdM === null ? "text-sm font-medium" : "block text-xl font-semibold tabular-nums sm:text-2xl"}>
          {amountUsdM === null ? "No indexed financing" : formatCapital(amountUsdM)}
        </span>
        {amountUsdM !== null && <>
          <span aria-hidden="true" className="my-2 block h-1 rounded-full bg-border">
            <span className="block h-full rounded-full bg-accent" style={{ width: `${(amountUsdM / scale) * 100}%` }} />
          </span>
          <span className="block text-xs text-muted">{records.length} {records.length === 1 ? "record" : "records"}</span>
        </>}
      </dd>
    </div>
  );
}

export function FundingYearComparison({ comparisons, reviewedAsOf }: { comparisons: Comparison[]; reviewedAsOf: string }) {
  const [year, setYear] = useState<number | undefined>(comparisons[0]?.selected.year);
  const comparison = comparisons.find(({ selected }) => selected.year === year) ?? comparisons[0];
  if (!comparison) return null;
  const { selected, previous, through, change } = comparison;
  const max = Math.max(selected.amountUsdM ?? 0, previous.amountUsdM ?? 0, 1);
  let period = "Full calendar years";
  if (through) {
    const [currentYear, month, day] = through.split("-").map(Number);
    period = month === 2 && day === 29
      ? `Year to date: Jan 1–Feb 29, ${currentYear} vs. Jan 1–Feb 28, ${previous.year}`
      : `Year to date: Jan 1–${shortDate.format(new Date(`${through}T00:00:00Z`))} in both years`;
  }
  return (
    <section id="funding-by-year" aria-labelledby="funding-by-year-title" className="mt-8 scroll-mt-6 rounded-xl border border-border bg-surface-raised p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div>
          <h2 id="funding-by-year-title" className="text-lg font-semibold">Funding by year</h2>
          <p className="mt-1 text-sm text-muted">Documented financing across indexed companies, including commitments.</p>
        </div>
        <label className="flex items-center gap-2 text-sm font-medium" htmlFor="funding-comparison-year">
          Compare year
          <select
            id="funding-comparison-year"
            className="rounded-md border border-border bg-background px-2 py-1.5 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            value={selected.year}
            onChange={(event) => setYear(Number(event.currentTarget.value))}
          >
            {comparisons.map(({ selected }) => <option key={selected.year} value={selected.year}>{selected.year}</option>)}
          </select>
        </label>
      </div>
      <div className="mt-4" aria-live="polite">
        <dl className="grid grid-cols-2 gap-2 sm:gap-3">
          <YearTotal total={previous} scale={max} />
          <YearTotal total={selected} scale={max} />
        </dl>
        <p className="mt-3 text-sm">
          <span className="font-semibold tabular-nums">{change === null ? "Comparison unavailable" : `${percent.format(change)} vs. ${previous.year}`}</span>
          <span className="text-muted"> · {period}</span>
        </p>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-muted">Partial public coverage, not total BCI market funding. Dates come from events, announcements, or reports, not necessarily cash received. Totals exclude amounts without a reliable year or with unresolved overlap or timing.</p>
      <p className="mt-1 text-xs text-muted">Index review checkpoint: <time dateTime={reviewedAsOf}>{formatFundingDate(reviewedAsOf, "day")}</time>.</p>
      {selected.year === 2026 && (
        <aside aria-label="2026 market context" data-funding-market-context className="mt-3 border-l-2 border-border pl-3 text-xs leading-relaxed text-muted">
          <p><span className="font-semibold text-foreground">2026 market context.</span>{" "}
            <a className="underline decoration-border underline-offset-2 hover:decoration-current" href="https://theneurotechnewsletter.substack.com/p/the-neurotech-funding-review-2026">The Neurotech Newsletter’s Dec. 17 review</a>{" "}
            reports $3.63B in disclosed private neurotech funding, including $2.55B in its broad BCI category covering retinal and prosthetic interfaces. The comparison above covers documented financing, including labeled commitments, for selected companies in this index.
          </p>
        </aside>
      )}
      {[selected, previous].filter((total) => total.records.length > 0).map((total) => (
        <details className="mt-3 border-t border-border pt-3" data-funding-source-year={total.year} key={`${selected.year}/${total.year}`}>
          <summary className="w-fit cursor-pointer rounded text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">Sources for {total.year} ({total.records.length})</summary>
          <ul className="mt-2 divide-y divide-border">
            {total.records.map((record) => (
              <li key={JSON.stringify([record.companySlug, record.announcedOn, record.stage])} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 py-2 text-sm">
                <div className="min-w-0">
                  <a className="font-medium underline decoration-border underline-offset-2 hover:decoration-current [overflow-wrap:anywhere]" href={record.sourceUrl}>{record.companyName} · {record.stage}</a>
                  <time className="mt-0.5 block text-xs text-muted" dateTime={record.announcedOn.slice(0, record.datePrecision === "year" ? 4 : record.datePrecision === "month" ? 7 : 10)}>{formatFundingRecordDate(record.announcedOn, record.datePrecision, record.dateBasis)}</time>
                  {record.originalAmount && <span className="block text-xs text-muted">{record.originalAmount}</span>}
                </div>
                <span className="tabular-nums">{formatCapital(record.amountUsdM)}</span>
              </li>
            ))}
          </ul>
        </details>
      ))}
    </section>
  );
}

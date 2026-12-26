"use client";

// Timeline of neurotechnology milestones across 2024–2026 on one continuous
// time axis. Fit year scales the axis so one calendar year fills the visible
// width (neighbouring years are a scroll away); Detail spreads the same axis
// wider. Every day-dated record keeps its exact, date-derived x position on
// the shared axis, so year boundaries are just gridlines rather than separate
// charts. An overview strip above the plot shows the whole period, the
// visible window (brush) and today; it and the filter row stay pinned while
// the page scrolls on wide screens. The Capital lane draws one cumulative
// financing line across the full period. The right summary rail folds from a
// handle on its divider. Legend pills expand inline into subcategories
// (acronyms carry a tooltip; ✕ collapses). Month- or year-precision records
// and genuinely undated milestones have separate shelves.

import { useEffect, useId, useMemo, useRef, useState } from "react";
import MILESTONES from "@/data/milestones.json";
import { FirmLogo } from "@/components/firm-logo";
import { lookupAcronym } from "@/components/abbr";
import { clampCenteredTooltipX } from "@/lib/tooltip-position";
import { formatFundingFxBasis } from "@/lib/funding-index";
import { capitalExclusionLabel, countedCapital } from "@/lib/funding-capital.mjs";

type Milestone = (typeof MILESTONES)[number] & { capitalTreatment?: string };

const STAGES = [
  { key: "capital", label: "Capital", color: "#22b8cf", soft: "rgba(34,184,207,0.12)" },
  { key: "clinical", label: "Clinical / regulatory", color: "#4c6ef5", soft: "rgba(76,110,245,0.12)" },
  { key: "commercial", label: "Commercial", color: "#9775fa", soft: "rgba(151,117,250,0.13)" },
] as const;
type StageKey = (typeof STAGES)[number]["key"];

// Annual figures show disclosed capital-lane financing, including explicitly
// labeled commitments; never transaction value, valuation, or cash receipts.
// Grants/performer awards are excluded. Neuralink $650m is a Series E raise.
const YEARS = [2024, 2025, 2026] as const;
const DAY = 86_400_000;
// One shared axis: Jan 1 of the first year to Dec 31 of the last.
const T0 = Date.UTC(YEARS[0], 0, 1);
const T1 = Date.UTC(YEARS[YEARS.length - 1], 11, 31);

const PLOT_TOP = 44; // year labels, then month labels, above the lanes
const LANE_LABEL_H = 20;
const ROW_H = 46;
const MARKER = 34;
const LOGO = 24;
const LANE_PAD_BOTTOM = 14;
const LANE_GAP = 8;
const MARKER_GAP = 4;
const DETAIL_YEAR_W = 1800; // px per calendar year in Detail
const PLOT_INSET = 28; // protects first/last marks, including their hover enlargement
const DEFAULT_VIEW_W = 960; // before the scroller is measured (SSR, first paint)
const DOCK_RADIUS = 100;
const DOCK_MAX = 0.5;
const OVERVIEW_H = 46;
const OVERVIEW_PAD = 8;

const dateOf = (s: string) => new Date(s + "T00:00:00Z").getTime();
const yearOf = (dateStr: string) => Number(dateStr.slice(0, 4));
const yearStart = (year: number) => Date.UTC(year, 0, 1);
const yearEnd = (year: number) => Date.UTC(year, 11, 31);
/** Position on the shared axis, in % of the plot width. */
const pctOf = (t: number) => ((t - T0) / (T1 - T0)) * 100;
const tOfPct = (p: number) => T0 + (p / 100) * (T1 - T0);
const clampT = (t: number) => Math.min(T1, Math.max(T0, t));
const inAxis = (m: Milestone) => Boolean(m.date) && dateOf(m.date!) >= T0 && dateOf(m.date!) <= T1;
const MONTHS = Array.from({ length: YEARS.length * 12 }, (_, i) => {
  const t = Date.UTC(YEARS[0], i, 1);
  return { i, t, label: new Date(t).toLocaleDateString("en-US", { month: "short", timeZone: "UTC" }) };
});

function milestonePeriod(m: Milestone): { start: number; end: number } | null {
  if (!m.date) return null;
  if (m.datePrecision === "day") return { start: dateOf(m.date), end: dateOf(m.date) };
  const year = yearOf(m.date);
  if (m.datePrecision === "year") return { start: Date.UTC(year, 0, 1), end: Date.UTC(year, 11, 31) };
  if (m.datePrecision === "month") {
    const month = Number(m.date.slice(5, 7)) - 1;
    return { start: Date.UTC(year, month, 1), end: Date.UTC(year, month + 1, 0) };
  }
  return null;
}
function fmtDay(t: number, withYear = true): string {
  return new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", ...(withYear ? { year: "numeric" } : {}), timeZone: "UTC" });
}
function fmtMonth(t: number): string {
  return new Date(t).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
}
function fmtRange(a: number, b: number): string {
  const sameYear = new Date(a).getUTCFullYear() === new Date(b).getUTCFullYear();
  return `${fmtDay(a, !sameYear)} – ${fmtDay(b)}`;
}
function fmtDateFull(dateStr: string, precision: string): string {
  if (precision === "year") return dateStr.slice(0, 4);
  return new Date(dateOf(dateStr)).toLocaleDateString("en-US", {
    month: "short", year: "numeric", ...(precision === "day" ? { day: "numeric" } : {}), timeZone: "UTC",
  });
}
function milestoneDateLabel(m: Milestone): string {
  if (!m.date) return "Exact date unknown";
  const basis = (m as Milestone & { dateBasis?: string }).dateBasis;
  const label = basis === "event" ? "Event date" : basis === "announcement" ? "Announced" : basis === "reported" ? "Reported" : "Date unverified";
  return `${label} ${fmtDateFull(m.date, m.datePrecision)}`;
}
function fmtUsd(m: number): string {
  return m >= 1000 ? `$${(m / 1000).toFixed(m % 1000 === 0 ? 0 : 1)}b` : `$${Math.round(m)}m`;
}
function isAward(m: Milestone): boolean {
  return m.stage === "capital" && ["grant", "award"].includes(m.activity.trim().toLowerCase());
}
const inScope = (m: Milestone, scope: "all" | "bci") => scope === "all" || (m as { scope?: string }).scope === "bci";
function financingInYear(year: number, scope: "all" | "bci" = "all"): number {
  return MILESTONES.filter(
    (m) => m.stage === "capital" && !isAward(m) && m.amountUsdM && m.date && yearOf(m.date) === year && inScope(m, scope),
  ).reduce((sum, m) => sum + countedCapital(m), 0);
}
function disclosedAmountLabel(amountUsdM: number): string {
  const value = amountUsdM >= 1000 ? amountUsdM / 1000 : amountUsdM;
  return `$${new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value)}${amountUsdM >= 1000 ? "b" : "m"}`;
}
function capitalActivityLabel(m: Milestone): string {
  if (m.stage !== "capital" || !m.amountUsdM || isAward(m) || m.capitalTreatment || m.datePrecision !== "day"
    || /^(?:over\b|>|≥)/i.test(m.activity.trim())) return m.activity;
  return `${m.activity.startsWith("~") ? "~" : ""}${disclosedAmountLabel(m.amountUsdM)} ${m.activity.includes("committed") ? "committed" : "financing"}`;
}
function expandActivity(activity: string): [string, string | null][] {
  return activity.split("/").map((tok) => [tok, lookupAcronym(tok.trim())?.expansion ?? null]);
}
function subcatOf(token: string): string {
  return token.trim().startsWith("$") ? "$" : token.trim();
}
function subcatsOf(m: Milestone): string[] {
  return Array.from(new Set(m.activity.split("/").map(subcatOf)));
}
function subcatLabel(sub: string): string {
  return sub === "$" ? "$ amount" : sub;
}

const ALL_SUBCATS: Record<StageKey, string[]> = (() => {
  const out = { capital: [], clinical: [], commercial: [] } as Record<StageKey, string[]>;
  for (const s of STAGES) {
    const set = new Set<string>();
    for (const m of MILESTONES) if (m.stage === s.key) subcatsOf(m).forEach((x) => set.add(x));
    out[s.key] = Array.from(set).sort((a, b) => a.localeCompare(b));
  }
  return out;
})();

/** Cumulative day-dated financing across the whole axis (no year resets, no extrapolation). */
function cumulativeCapital(scope: "all" | "bci" = "all") {
  const caps = MILESTONES.filter(
    (m) => m.stage === "capital" && !isAward(m) && countedCapital(m) > 0 && m.datePrecision === "day" && inAxis(m) && inScope(m, scope),
  ).sort((a, b) => (a.date! < b.date! ? -1 : 1));
  let s = 0;
  return caps.map((m) => { s += countedCapital(m); return { t: dateOf(m.date!), y: s }; });
}

export function MilestoneTimeline() {
  const filterId = useId();
  const [sel, setSel] = useState<Record<StageKey, Set<string>>>({
    capital: new Set(ALL_SUBCATS.capital),
    clinical: new Set(ALL_SUBCATS.clinical),
    commercial: new Set(ALL_SUBCATS.commercial),
  });
  const [scopeFilter, setScopeFilter] = useState<"all" | "bci">("all");
  const [openStage, setOpenStage] = useState<StageKey | null>(null);
  const [selectedYear, setFocusYearRaw] = useState<number | null>(null);
  const [railOpen, setRailOpen] = useState(true);
  const [viewMode, setViewMode] = useState<"fit" | "detail">("fit");
  const [now, setNow] = useState<number | null>(null);
  // A manual year always wins, even if chosen before the clock initializes.
  const currentYear = now == null ? YEARS[YEARS.length - 1] : new Date(now).getUTCFullYear();
  const focusYear = selectedYear ?? YEARS.reduce<number>((nearest, candidate) =>
    Math.abs(candidate - currentYear) < Math.abs(nearest - currentYear) ? candidate : nearest, YEARS[YEARS.length - 1]);
  const [dock, setDock] = useState<{ x: number; y: number; w: number } | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [tip, setTip] = useState<{ m: Milestone; x: number; y: number; below: boolean } | null>(null);
  const [pillTip, setPillTip] = useState<{ text: string; x: number; y: number } | null>(null);
  // A drag-selected window on the shared axis, in % of the plot width.
  const [selRange, setSelRange] = useState<{ a: number; b: number } | null>(null);
  const [viewW, setViewW] = useState(0);
  const [overviewW, setOverviewW] = useState(0);
  const [scrollLeft, setScrollLeft] = useState(0);
  const [stuck, setStuck] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const plotRef = useRef<HTMLDivElement>(null);
  const overviewRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const dragStart = useRef<number | null>(null);
  const dragged = useRef(false);
  // Where to put the viewport after the next layout change: a date and how to align it.
  const pendingPlace = useRef<{ t: number; align: "year" | "center" } | null>(null);
  const placedInitially = useRef(false);

  useEffect(() => {
    const utcToday = () => {
      const date = new Date(Date.now());
      return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
    };
    // Initialize after hydration so server and client markup agree.
    const initialize = window.setTimeout(() => setNow(utcToday()), 0);
    const timer = window.setInterval(() => setNow(utcToday()), 60_000);
    return () => { window.clearTimeout(initialize); window.clearInterval(timer); };
  }, []);

  // Axis width. Fit year: the longest calendar year fits the visible width
  // exactly. Detail: a fixed, wider scale. Logos never shrink; dense stretches
  // pack into extra rows instead.
  const yearW = (viewW > 0 ? viewW : DEFAULT_VIEW_W) - 2 * PLOT_INSET;
  const plotW = Math.round(viewMode === "fit"
    ? Math.max(yearW, 240) * ((T1 - T0 + DAY) / (365 * DAY))
    : DETAIL_YEAR_W * ((T1 - T0) / (365.25 * DAY)));
  const frameW = plotW + 2 * PLOT_INSET;

  const centerT = () => {
    const el = scrollRef.current;
    if (!el || el.clientWidth === 0) return yearStart(focusYear) + 182 * DAY;
    return clampT(tOfPct(((el.scrollLeft + el.clientWidth / 2 - PLOT_INSET) / plotW) * 100));
  };
  const scrollTargetFor = (t: number, align: "year" | "center", width = plotW) => {
    const el = scrollRef.current;
    const clientW = el?.clientWidth ?? 0;
    const left = align === "year"
      ? (pctOf(yearStart(new Date(t).getUTCFullYear())) / 100) * width
      : PLOT_INSET + (pctOf(t) / 100) * width - clientW / 2;
    return Math.max(0, Math.min(width + 2 * PLOT_INSET - clientW, left));
  };
  const scrollToT = (t: number, align: "year" | "center", smooth = true) => {
    const el = scrollRef.current;
    if (!el) return;
    const left = scrollTargetFor(t, align);
    if (smooth && typeof el.scrollTo === "function") el.scrollTo({ left, behavior: "smooth" });
    else el.scrollLeft = left;
    setScrollLeft(left);
  };

  // Measure the scroller and the overview; re-anchor the viewport on resizes.
  useEffect(() => {
    const el = scrollRef.current;
    const ov = overviewRef.current;
    if (!el) return;
    const measure = () => {
      const w = el.clientWidth;
      setViewW((prev) => {
        if (prev !== w && prev > 0 && placedInitially.current) {
          pendingPlace.current = { t: centerT(), align: viewMode === "fit" ? "year" : "center" };
        }
        return w;
      });
      if (ov) setOverviewW(ov.getBoundingClientRect().width);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    if (ov) observer.observe(ov);
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode, railOpen]);

  // Open on today: the current year fitted to the width, or centred in Detail.
  useEffect(() => {
    if (now == null || placedInitially.current) return;
    placedInitially.current = true;
    pendingPlace.current = { t: clampT(now), align: viewMode === "fit" ? "year" : "center" };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now]);

  // Apply a pending placement once the axis width for the new layout is known.
  useEffect(() => {
    const target = pendingPlace.current;
    if (!target) return;
    pendingPlace.current = null;
    scrollToT(target.t, target.align, false);
  });

  // Hairline under the pinned controls once they stick.
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([entry]) => setStuck(!entry.isIntersecting && entry.boundingClientRect.top < 0));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const scrollFrame = useRef<number | null>(null);
  const onScroll = () => {
    if (scrollFrame.current != null) return;
    const run = () => { scrollFrame.current = null; syncScroll(); };
    if (typeof window.requestAnimationFrame === "function") scrollFrame.current = window.requestAnimationFrame(run);
    else run();
  };
  const syncScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    setScrollLeft(el.scrollLeft);
    if (el.clientWidth === 0) return;
    const year = new Date(centerT()).getUTCFullYear();
    if (YEARS.some((y) => y === year) && year !== focusYear) setFocusYearRaw(year);
  };

  // The window currently on screen. Unmeasured (SSR, tests): the year in view.
  const visible = useMemo(() => {
    if (!viewW) return { a: yearStart(focusYear), b: yearEnd(focusYear) };
    const a = clampT(tOfPct(((scrollLeft + 3) / plotW) * 100));
    const b = clampT(tOfPct(((scrollLeft + viewW - 2 * PLOT_INSET) / plotW) * 100) - 1.5 * DAY);
    return { a, b: Math.max(a, b) };
  }, [scrollLeft, plotW, viewW, focusYear]);

  const focusOn = (year: number) => {
    setFocusYearRaw(year);
    setSelRange(null);
    scrollToT(yearStart(year) + (viewMode === "fit" ? 0 : 150 * DAY), viewMode === "fit" ? "year" : "center");
  };
  const changeMode = (mode: "fit" | "detail") => {
    if (mode === viewMode) return;
    pendingPlace.current = { t: centerT(), align: mode === "fit" ? "year" : "center" };
    setViewMode(mode); setDock(null); setHovered(null); setTip(null);
  };
  const changeRail = (open: boolean) => {
    pendingPlace.current = { t: centerT(), align: viewMode === "fit" ? "year" : "center" };
    setRailOpen(open);
  };

  const matches = (m: Milestone) => {
    if (!inScope(m, scopeFilter)) return false;
    return subcatsOf(m).some((sub) => sel[m.stage as StageKey]?.has(sub));
  };

  const { lanes, totalH, undated, periodRecords } = useMemo(() => {
    let y = PLOT_TOP;
    const lanes = [];
    for (const stage of STAGES.filter((s) => sel[s.key].size > 0)) {
      const evs = MILESTONES.filter((m) => m.stage === stage.key && m.datePrecision === "day" && inAxis(m) && matches(m))
        .sort((a, b) => (a.date! < b.date! ? -1 : 1));
      if (evs.length === 0) continue;
      // Pack in rendered pixels, but keep the exact date-derived x coordinate.
      const rowLast: number[] = [];
      const placed = evs.map((m) => {
        const left = pctOf(dateOf(m.date!));
        let row = rowLast.findIndex((last) => ((left - last) / 100) * plotW >= MARKER + MARKER_GAP);
        if (row === -1) { row = rowLast.length; rowLast.push(left); } else { rowLast[row] = left; }
        return { m, left, row };
      });
      const nRows = Math.max(1, ...placed.map((p) => p.row + 1));
      const height = LANE_LABEL_H + nRows * ROW_H + LANE_PAD_BOTTOM;
      const top = y;
      y += height + LANE_GAP;
      lanes.push({ stage, placed, height, top });
    }
    const undated = MILESTONES.filter((m) => !m.date && matches(m));
    const periodRecords = MILESTONES.filter((m) => m.date && m.datePrecision !== "day" && inAxis(m) && matches(m))
      .sort((a, b) => (a.date! < b.date! ? -1 : 1));
    return { lanes, totalH: Math.max(y, PLOT_TOP + 120), undated, periodRecords };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel, scopeFilter, plotW]);

  // Summary: a drag-selected window, otherwise the calendar year in view.
  const agg = useMemo(() => {
    const [t1, t2] = selRange
      ? [tOfPct(Math.min(selRange.a, selRange.b)), tOfPct(Math.max(selRange.a, selRange.b))]
      : [yearStart(focusYear), yearEnd(focusYear)];
    const rows = STAGES.filter((s) => sel[s.key].size > 0).map((stage) => {
      const candidates = MILESTONES.filter((m) => m.stage === stage.key && m.date && matches(m))
        .map((m) => ({ m, period: milestonePeriod(m) }));
      // A partial date belongs to the window only when its entire disclosed
      // interval fits. Overlap alone leaves its allocation and count unknown.
      const evs = candidates.filter(({ period }) => period && period.start >= t1 && period.end <= t2).map(({ m }) => m);
      const uncertain = candidates.filter(({ period }) => period && period.start <= t2 && period.end >= t1
        && !(period.start >= t1 && period.end <= t2)).map(({ m }) => m);
      const uncertainFinancing = uncertain.filter((m) => m.stage === "capital" && !isAward(m));
      const usd = evs.filter((m) => !isAward(m)).reduce((s, m) => s + countedCapital(m), 0);
      const rounds = evs.filter((m) => m.stage === "capital" && !isAward(m)).length;
      const byType: Record<string, number> = {};
      evs.forEach((m) => subcatsOf(m).forEach((sub) => { if (sub !== "$") byType[sub] = (byType[sub] ?? 0) + 1; }));
      const breakdown = Object.entries(byType).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${v} ${k}`).join(" · ");
      return { stage, count: evs.length, usd, rounds, breakdown, uncertainCount: uncertain.length,
        uncertainRounds: uncertainFinancing.length, uncertainUsd: uncertainFinancing.reduce((sum, m) => sum + countedCapital(m), 0) };
    });
    return { t1, t2, rows };
  }, [sel, selRange, focusYear, scopeFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  const cumulative = useMemo(() => cumulativeCapital(scopeFilter), [scopeFilter]);

  const clickGroup = (key: StageKey) => {
    if (openStage !== key) { setOpenStage(key); return; }
    setSel((v) => ({ ...v, [key]: v[key].size === ALL_SUBCATS[key].length ? new Set<string>() : new Set(ALL_SUBCATS[key]) }));
  };
  const toggleSub = (stage: StageKey, sub: string) =>
    setSel((v) => {
      const next = new Set(v[stage]);
      if (next.has(sub)) next.delete(sub); else next.add(sub);
      return { ...v, [stage]: next };
    });

  const showTip = (e: React.MouseEvent<HTMLElement> | React.FocusEvent<HTMLElement>, m: Milestone) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = clampCenteredTooltipX(r.left + r.width / 2, 288);
    const below = r.top < 190;
    setTip({ m, x, y: below ? r.bottom + 8 : r.top - 8, below });
  };
  const stageColor = (key: string) => STAGES.find((s) => s.key === key)?.color;

  const dockScale = (leftPct: number, absY: number) => {
    if (!dock || viewMode === "fit") return 1;
    const mx = (leftPct / 100) * dock.w;
    const dist = Math.hypot(mx - dock.x, absY - dock.y);
    return 1 + DOCK_MAX * Math.max(0, 1 - dist / DOCK_RADIUS);
  };
  const xToPct = (clientX: number) => {
    const r = plotRef.current!.getBoundingClientRect();
    return Math.min(Math.max((clientX - r.left) / r.width, 0), 1) * 100;
  };

  const capitalLine = (H: number) => {
    const pts = [{ x: 0, y: 0 }, ...cumulative.map((p) => ({ x: pctOf(p.t), y: p.y }))];
    const last = pts[pts.length - 1];
    const yMax = last.y || 1;
    const ys = (v: number) => H - 5 - (v / yMax) * (H - 12);
    return { solid: pts.map((p) => `${p.x.toFixed(2)},${ys(p.y).toFixed(2)}`).join(" "), last, total: last.y };
  };

  // Overview strip: the whole period, one dot per plotted record, the visible
  // window as a brush. Click or drag to move the timeline.
  const ovInner = Math.max(1, (overviewW || 800) - 2 * OVERVIEW_PAD);
  const ovX = (t: number) => OVERVIEW_PAD + (pctOf(t) / 100) * ovInner;
  const ovT = (clientX: number) => {
    const r = overviewRef.current!.getBoundingClientRect();
    return clampT(T0 + ((clientX - r.left - OVERVIEW_PAD) / ovInner) * (T1 - T0));
  };
  const ovDrag = useRef<{ offset: number } | null>(null);
  const onOverviewDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const t = ovT(e.clientX);
    const width = visible.b - visible.a;
    const onBrush = t >= visible.a && t <= visible.b;
    ovDrag.current = { offset: onBrush ? t - visible.a : width / 2 };
    e.currentTarget.setPointerCapture?.(e.pointerId);
    onOverviewMove(e);
  };
  const onOverviewMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!ovDrag.current) return;
    const el = scrollRef.current;
    if (!el) return;
    const left = (pctOf(ovT(e.clientX) - ovDrag.current.offset) / 100) * plotW;
    el.scrollLeft = Math.max(0, Math.min(frameW - el.clientWidth, left));
    syncScroll();
  };
  const plotted = lanes.flatMap((l) => l.placed.map((p) => ({ ...p, stage: l.stage })));
  const eventsInYear = (year: number) => plotted.filter((p) => yearOf(p.m.date!) === year).length;

  const overview = (
    <div data-milestone-overview className="mt-3">
      <div ref={overviewRef} className="relative">
        <svg width="100%" height={OVERVIEW_H} className="block cursor-pointer touch-none select-none"
          onPointerDown={onOverviewDown} onPointerMove={onOverviewMove} onPointerUp={() => { ovDrag.current = null; }}
          aria-hidden>
          {YEARS.map((year, i) => (
            <rect key={year} x={ovX(yearStart(year))} y={0} width={ovX(i === YEARS.length - 1 ? T1 : yearStart(year + 1)) - ovX(yearStart(year))}
              height={OVERVIEW_H} rx={i === 0 ? 6 : 0} fill={i % 2 ? "var(--surface-raised)" : "var(--background)"} opacity={0.7} />
          ))}
          {YEARS.slice(1).map((year) => (
            <line key={year} x1={ovX(yearStart(year))} x2={ovX(yearStart(year))} y1={0} y2={OVERVIEW_H} stroke="var(--border-strong)" />
          ))}
          {STAGES.map((stage, r) => plotted.filter((p) => p.stage.key === stage.key).map((p) => (
            <circle key={`${p.m.company}-${p.m.activity}-${p.m.date}`} cx={ovX(dateOf(p.m.date!))} cy={10 + r * 13} r={3} fill={stage.color} opacity={0.85} />
          )))}
          {now != null && now >= T0 && now <= T1 && (
            <line x1={ovX(now)} x2={ovX(now)} y1={0} y2={OVERVIEW_H} stroke="var(--accent)" strokeWidth={1.5} strokeDasharray="3 3" />
          )}
          <rect data-milestone-brush x={ovX(visible.a)} y={1} width={Math.max(6, ovX(visible.b) - ovX(visible.a))} height={OVERVIEW_H - 2}
            rx={6} fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth={1.5} style={{ cursor: "grab" }} />
        </svg>
        <div className="relative mt-1 h-5">
          {YEARS.map((year) => (
            <button key={year} type="button" onClick={() => focusOn(year)}
              aria-label={`Focus ${year}: ${fmtUsd(financingInYear(year, scopeFilter))} financing`}
              className={`absolute top-0 rounded px-1 text-[12px] font-semibold transition-colors hover:text-accent ${focusYear === year ? "text-foreground" : "text-muted"}`}
              style={{ left: ovX(yearStart(year)) - 4 }}>
              {year} <span className={`tnum font-medium text-muted ${overviewW > 0 && overviewW < 520 ? "sr-only" : ""}`}>· {eventsInYear(year)} events</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );

  const plot = (
    <div
      ref={scrollRef}
      onScroll={onScroll}
      className="milestone-year-scroll"
      style={{ height: totalH + 8 }}
      tabIndex={0}
      aria-label={`${focusYear} timeline. ${viewMode === "fit"
        ? "One calendar year fits the width; scroll for the neighbouring years."
        : "Scroll horizontally to move through time."}`}
    >
      <div data-milestone-frame className="box-border" style={{ width: frameW, paddingInline: PLOT_INSET }}>
        <div
          ref={plotRef}
          data-milestone-plot
          className="relative cursor-crosshair select-none"
          style={{ width: "100%", height: totalH }}
          onPointerDown={(e) => { dragStart.current = xToPct(e.clientX); dragged.current = false; setSelRange(null); }}
          onPointerMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            setDock({ x: e.clientX - rect.left, y: e.clientY - rect.top, w: rect.width });
            if (dragStart.current != null) {
              const p = xToPct(e.clientX);
              if (Math.abs(p - dragStart.current) > 0.15) { dragged.current = true; setSelRange({ a: dragStart.current, b: p }); }
            }
          }}
          onPointerUp={() => { if (dragStart.current != null && !dragged.current) setSelRange(null); dragStart.current = null; }}
          onMouseLeave={() => setDock(null)}
        >
          {lanes.map((l) => {
            const cap = l.stage.key === "capital" ? capitalLine(l.height) : null;
            return (
              <div key={l.stage.key} className="absolute left-0 right-0 rounded-xl" style={{ top: l.top, height: l.height, background: l.stage.soft }}>
                {cap && (
                  <svg className="pointer-events-none absolute inset-0" width="100%" height={l.height} viewBox={`0 0 100 ${l.height}`} preserveAspectRatio="none" aria-hidden>
                    <polyline points={cap.solid} fill="none" stroke={l.stage.color} strokeWidth={1.5} opacity={0.55} vectorEffect="non-scaling-stroke" />
                  </svg>
                )}
                {cap && cap.total > 0 && (
                  <span data-milestone-cumulative className="tnum pointer-events-none absolute top-1 -translate-x-full whitespace-nowrap pr-2 text-[12px] font-semibold" style={{ left: `${cap.last.x}%`, color: "#0e7c8c" }}>
                    {fmtUsd(cap.total)} since {fmtMonth(T0)}
                  </span>
                )}
                <span data-milestone-lane-label className="sticky left-2.5 z-[3] ml-2.5 mt-0.5 inline-block text-[12px] font-semibold leading-4 text-foreground">{l.stage.label}</span>
              </div>
            );
          })}

          {selRange && (
            <div className="pointer-events-none absolute bottom-0 top-0 rounded-md border-x" style={{ left: `${Math.min(selRange.a, selRange.b)}%`, width: `${Math.abs(selRange.a - selRange.b)}%`, background: "var(--accent-soft)", borderColor: "var(--accent)", opacity: 0.6, zIndex: 3 }} />
          )}

          {/* Year boundaries are gridlines on the one axis, labeled with that year's financing. */}
          {YEARS.map((year) => (
            <div key={year} data-milestone-year={year} className="pointer-events-none absolute bottom-0 top-0" style={{ left: `${pctOf(yearStart(year))}%`, zIndex: 1 }}>
              {year !== YEARS[0] && <div className="absolute bottom-0 top-0 border-l border-border-strong" />}
              <div className="absolute top-0 whitespace-nowrap pl-1.5 text-[12px]">
                <span className="font-semibold text-foreground">{year}</span>{" "}
                <span className="tnum text-muted">{fmtUsd(financingInYear(year, scopeFilter))}</span> <span className="text-muted">financing</span>
              </div>
            </div>
          ))}
          {MONTHS.map((mo) => {
            if (mo.i === 0) return null;
            const left = pctOf(mo.t);
            const monthPx = plotW / MONTHS.length;
            const showLabel = mo.i % 12 !== 0 && (monthPx >= 34 || mo.i % 3 === 0);
            return (
              <div key={mo.t} className="absolute bottom-0" style={{ left: `${left}%`, top: 20, zIndex: 1 }}>
                {mo.i % 12 !== 0 && <div className="absolute bottom-0 top-4 border-l border-border/70" />}
                {showLabel && <div className="absolute top-0 -translate-x-1/2 whitespace-nowrap text-[12px] font-medium text-muted">{mo.label}</div>}
              </div>
            );
          })}

          {now != null && now >= T0 && now <= T1 && (
            <div data-milestone-today aria-label={`Today: ${fmtDay(now)}`} className="pointer-events-none absolute bottom-0" style={{ left: `${pctOf(now)}%`, top: 20, zIndex: 2 }}>
              <div className="absolute bottom-0 top-4 border-l-2 border-dashed" style={{ borderColor: "var(--accent)" }} />
              <div className="absolute top-4 -translate-x-1/2 whitespace-nowrap rounded-full bg-accent px-1.5 py-0.5 text-[12px] font-semibold" style={{ color: "var(--accent-foreground)" }}>today</div>
            </div>
          )}

          {lanes.flatMap((l) =>
            l.placed.map(({ m, left, row }) => {
              const top = l.top + LANE_LABEL_H + row * ROW_H;
              const scale = dockScale(left, top + MARKER / 2);
              const color = l.stage.color;
              const key = `${m.company}-${m.activity}-${m.date}`;
              const px = (left / 100) * plotW;
              const isHover = hovered === key && viewMode === "detail" && px >= 60 && px <= plotW - 60;
              return (
                <a
                  key={key}
                  href={m.sourceUrl ?? undefined}
                  target="_blank"
                  rel="noreferrer"
                  onMouseEnter={(e) => { setHovered(key); showTip(e, m); }}
                  onMouseLeave={() => { setHovered(null); setTip(null); }}
                  onFocus={(e) => showTip(e, m)}
                  onBlur={() => setTip(null)}
                  onKeyDown={(e) => { if (e.key === "Escape") { setTip(null); setHovered(null); } }}
                  aria-describedby={tip?.m === m ? `${filterId}-detail` : undefined}
                  onClick={(e) => { if (dragged.current) e.preventDefault(); }}
                  className={`absolute flex items-center rounded-full border-2 bg-surface shadow-sm transition-transform duration-100 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${m.sourceUrl ? "cursor-pointer" : "cursor-default"}`}
                  style={{
                    left: `${left}%`, top, height: MARKER,
                    width: isHover ? "auto" : MARKER,
                    paddingLeft: isHover ? 4 : 0, paddingRight: isHover ? 11 : 0,
                    justifyContent: isHover ? "flex-start" : "center",
                    borderColor: color,
                    transform: `translateX(-50%) scale(${scale.toFixed(3)})`,
                    transformOrigin: "center",
                    zIndex: isHover ? 40 : scale > 1.02 ? Math.round(scale * 20) : 4,
                  }}
                  aria-label={`${m.company} — ${m.activity}`}
                >
                  <FirmLogo src={m.logo} name={m.company} size={LOGO} />
                  {isHover && <span className="ml-1.5 whitespace-nowrap text-[12px] font-semibold">{m.company}</span>}
                </a>
              );
            }),
          )}
        </div>
      </div>
    </div>
  );

  // Rail sparkline: cumulative financing across the whole period, with the
  // summarized window shaded.
  const SPARK_W = 176, SPARK_H = 34;
  const sx = (t: number) => (pctOf(t) / 100) * SPARK_W;
  const sparkTotal = cumulative.length ? cumulative[cumulative.length - 1].y : 0;
  const sparkPath = [{ t: T0, y: 0 }, ...cumulative]
    .map((p, i) => `${i ? "L" : "M"}${sx(p.t).toFixed(1)},${(SPARK_H - 3 - (p.y / (sparkTotal || 1)) * (SPARK_H - 6)).toFixed(1)}`).join("");

  const foldHandle = (open: boolean) => (
    <div className="pointer-events-none absolute -left-[13px] top-0 h-full">
      <button type="button" onClick={() => changeRail(!open)}
        aria-label={open ? "Fold side panel" : "Open side panel"} title={open ? "Fold the panel to widen the timeline" : "Show the summary panel"}
        className="pointer-events-auto sticky top-[46vh] grid h-[26px] w-[26px] place-items-center rounded-full border border-border-strong bg-surface text-muted shadow-sm transition-colors hover:border-accent hover:text-accent">
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d={open ? "M9 6l6 6-6 6" : "M15 6l-6 6 6 6"} />
        </svg>
      </button>
    </div>
  );

  const shelfCard = (m: Milestone) => (
    <a key={`${m.company}-${m.activity}-${m.date}`} href={m.sourceUrl ?? undefined} target="_blank" rel="noreferrer"
      onMouseEnter={(e) => showTip(e, m)} onMouseLeave={() => setTip(null)}
      onFocus={(e) => showTip(e, m)} onBlur={() => setTip(null)}
      onKeyDown={(e) => { if (e.key === "Escape") setTip(null); }}
      aria-describedby={tip?.m === m ? `${filterId}-detail` : undefined}
      aria-label={`${m.company} — ${m.activity}`}
      className="flex min-w-0 max-w-full items-center gap-2 rounded-lg border border-dashed border-border-strong bg-surface px-2 py-1.5 text-[12px] focus-visible:outline-2 focus-visible:outline-accent">
      <FirmLogo src={m.logo} name={m.company} size={LOGO} />
      <span className="min-w-0"><span className="font-semibold">{m.company}</span> · {m.activity}<span className="block text-muted">{milestoneDateLabel(m)}</span></span>
    </a>
  );

  return (
    <div>
      <div ref={sentinelRef} aria-hidden />
      {/* Filters, layout controls and the overview stay pinned while the lanes scroll by. */}
      <div className={`relative z-20 -mx-2 bg-surface px-2 pb-3 lg:sticky lg:top-0 lg:pt-3 ${stuck ? "lg:border-b lg:border-border lg:shadow-[0_6px_12px_-12px_rgba(0,0,0,0.25)]" : ""}`}>
        <div className="flex flex-wrap items-center gap-2">
          {/* Scope filter toggle */}
          <div className="inline-flex rounded-full border border-border bg-surface-raised p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setScopeFilter("all")}
              className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                scopeFilter === "all" ? "bg-foreground text-background shadow-sm" : "text-muted hover:text-foreground"
              }`}
            >
              All neurotech <span className="tnum ml-1 opacity-75">{MILESTONES.length}</span>
            </button>
            <button
              type="button"
              onClick={() => setScopeFilter("bci")}
              className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                scopeFilter === "bci" ? "bg-foreground text-background shadow-sm" : "text-muted hover:text-foreground"
              }`}
            >
              BCI only <span className="tnum ml-1 opacity-75">{MILESTONES.filter((m) => (m as { scope?: string }).scope === "bci").length}</span>
            </button>
          </div>

          <span className="mx-0.5 hidden h-4 w-px bg-border sm:inline-block" aria-hidden />

          {/* Stage filters */}
          {STAGES.map((s) => {
            const subs = ALL_SUBCATS[s.key];
            const selected = sel[s.key];
            const total = MILESTONES.filter((m) => m.stage === s.key && inScope(m, scopeFilter)).length;
            const open = openStage === s.key;
            const noneOn = selected.size === 0;
            return (
              <div key={s.key} className={`flex min-w-0 flex-wrap items-center gap-1.5 ${open ? "w-full" : ""}`}>
                <button type="button" onClick={() => clickGroup(s.key)} aria-expanded={open} aria-controls={`${filterId}-${s.key}`}
                  className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${open ? "border-border-strong bg-surface-raised" : noneOn ? "border-border opacity-40" : "border-border-strong"}`}>
                  <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />
                  {s.label}
                  <span className="tnum text-muted">{total}</span>
                  <span className="milestone-filter-chevron text-[12px] text-muted" aria-hidden>▸</span>
                </button>
                {/* Zero-width grids still wrap into tall invisible stacks; closed controls must leave layout. */}
                <div id={`${filterId}-${s.key}`} className={`milestone-filter-options min-w-0 max-w-full ${open ? "grid flex-1 basis-full grid-cols-[1fr] sm:basis-auto" : "hidden"}`}>
                  <div className="min-w-0 overflow-hidden">
                    <div className="flex flex-wrap items-center gap-1.5 pr-1">
                      <span className="mx-0.5 h-5 w-px shrink-0 bg-border-strong" aria-hidden />
                      {subs.map((sub) => {
                        const on = selected.has(sub);
                        const count = MILESTONES.filter((m) => m.stage === s.key && inScope(m, scopeFilter) && subcatsOf(m).includes(sub)).length;
                        const expansion = lookupAcronym(sub)?.expansion;
                        return (
                          <button key={sub} type="button" onClick={() => toggleSub(s.key, sub)}
                            onMouseEnter={(e) => { if (!expansion) return; const r = e.currentTarget.getBoundingClientRect(); setPillTip({ text: expansion, x: clampCenteredTooltipX(r.left + r.width / 2, Math.min(280, expansion.length * 7 + 24)), y: r.top - 6 }); }}
                            onMouseLeave={() => setPillTip(null)} aria-pressed={on}
                            className={`flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[12px] font-medium transition-all ${on ? "border-border-strong" : "border-border opacity-40"}`}
                            style={on ? { borderColor: s.color } : undefined}>
                            {subcatLabel(sub)}
                            <span className="tnum text-muted">{count}</span>
                          </button>
                        );
                      })}
                      <button type="button" onClick={() => setOpenStage(null)} aria-label={`Collapse ${s.label}`} title="Collapse"
                        className="ml-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-border text-muted transition-colors hover:border-border-strong hover:text-foreground">
                        <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span data-milestone-range className="tnum mr-1 min-w-[10.5rem] text-sm font-semibold">{fmtMonth(visible.a)} – {fmtMonth(visible.b)}</span>
          <div className="inline-flex rounded-full border border-border bg-surface-raised p-0.5" role="group" aria-label="Timeline layout">
            {([["fit", "Fit year"], ["detail", "Detail"]] as const).map(([mode, label]) => (
              <button key={mode} type="button" aria-pressed={viewMode === mode} onClick={() => changeMode(mode)}
                className={`rounded-full px-3 py-1.5 text-[12px] font-medium ${viewMode === mode ? "bg-foreground text-background" : "text-muted hover:text-foreground"}`}>
                {label}
              </button>
            ))}
          </div>
          {now != null && now >= T0 && now <= T1 && (
            <button type="button" onClick={() => { setSelRange(null); scrollToT(now, viewMode === "fit" ? "year" : "center"); }}
              className="rounded-full border border-border-strong px-3 py-1.5 text-[12px] font-medium transition-colors hover:border-accent hover:text-accent">
              Jump to today
            </button>
          )}
        </div>

        {overview}
      </div>

      <div className="mt-2 flex gap-4">
        <div className="min-w-0 flex-1">
          {plot}

          {periodRecords.length > 0 && (
            <section data-milestone-period-records aria-label="Period-level records" className="mt-3 border-t border-dashed border-border pt-3">
              <h3 className="text-[12px] font-semibold text-foreground">Period-level records</h3>
              <p className="mt-1 text-[12px] text-muted">These were only reported to the month or year, not to an exact day, so they can’t be placed on the timeline. Their financing amounts still count toward that year’s total, but not toward the cumulative line.</p>
              <div className="mt-2 flex flex-wrap gap-2">{periodRecords.map(shelfCard)}</div>
            </section>
          )}

          {undated.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-dashed border-border pt-3">
              <span className="mr-1 text-[12px] font-semibold text-muted">Date unknown</span>
              {undated.map((m) => (
                <a key={`${m.company}-${m.activity}-${m.date ?? "undated"}`} href={m.sourceUrl ?? undefined} target="_blank" rel="noreferrer"
                  onMouseEnter={(e) => showTip(e, m)} onMouseLeave={() => setTip(null)}
                  onFocus={(e) => showTip(e, m)} onBlur={() => setTip(null)}
                  onKeyDown={(e) => { if (e.key === "Escape") setTip(null); }}
                  aria-describedby={tip?.m === m ? `${filterId}-detail` : undefined}
                  className={`grid place-items-center rounded-full border-2 border-dashed bg-surface transition-transform hover:scale-110 ${m.sourceUrl ? "cursor-pointer hover:border-solid" : "cursor-default"}`}
                  style={{ width: MARKER, height: MARKER, borderColor: stageColor(m.stage) }} aria-label={`${m.company} — ${m.activity} (date unknown)`}>
                  <FirmLogo src={m.logo} name={m.company} size={LOGO} />
                </a>
              ))}
            </div>
          )}
        </div>

        {/* Collapsible summary rail; the fold handle sits on its divider. */}
        {railOpen ? (
          <aside className="relative hidden w-52 shrink-0 border-l border-border pl-5 lg:block">
            {foldHandle(true)}
            <div className="mb-2 text-[12px] font-semibold text-muted">Indexed financing</div>
            {YEARS.map((year) => (
              <button key={year} type="button" onClick={() => focusOn(year)}
                className={`mb-1 flex w-full flex-col gap-0.5 rounded px-1 py-1 text-left transition-colors hover:bg-surface-raised ${focusYear === year ? "bg-surface-raised" : ""}`}>
                <span className="tnum flex items-baseline justify-between text-[13px]">
                  <span className={focusYear === year ? "font-semibold text-foreground" : "text-muted"}>{year}</span>
                  <span className="font-semibold">{fmtUsd(financingInYear(year, scopeFilter))}</span>
                </span>
              </button>
            ))}
            {cumulative.length > 1 && (
              <svg width={SPARK_W} height={SPARK_H} viewBox={`0 0 ${SPARK_W} ${SPARK_H}`} className="mt-1 block" aria-hidden>
                <rect x={sx(agg.t1)} y={0} width={Math.max(2, sx(agg.t2) - sx(agg.t1))} height={SPARK_H} fill="var(--accent-soft)" />
                {YEARS.slice(1).map((year) => <line key={year} x1={sx(yearStart(year))} x2={sx(yearStart(year))} y1={0} y2={SPARK_H} stroke="var(--border-strong)" />)}
                <path d={sparkPath} fill="none" stroke="var(--accent)" strokeWidth={1.5} />
              </svg>
            )}
            <div className="mt-1 px-1 text-[12px] leading-snug text-muted">Sum of disclosed financing, including labeled commitments. Click a year to jump to it.</div>

            <div className="mt-4 border-t border-border pt-3">
              <div className="mb-1 flex items-center justify-between">
                <span className="text-[12px] font-semibold text-muted">{selRange ? "Selected window" : "Full year"}</span>
                {selRange && <button type="button" onClick={() => setSelRange(null)} className="text-[12px] font-medium text-accent hover:underline">clear</button>}
              </div>
              <div className="tnum mb-3 text-[12px] text-muted">{fmtRange(agg.t1, agg.t2)}</div>
              <div className="space-y-3">
                {agg.rows.map((r) => (
                  <div key={r.stage.key}>
                    <div className="mb-0.5 flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full" style={{ background: r.stage.color }} />
                      <span className="text-[12px] font-semibold">{r.stage.label}</span>
                    </div>
                    {r.uncertainCount > 0 && <div className="text-[12px] text-muted">Located in window</div>}
                    {r.stage.key === "capital" ? (
                      <>
                        <div className="tnum text-[15px] font-semibold">{fmtUsd(r.usd)}</div>
                        <div className="text-[12px] text-muted">{r.rounds} {r.uncertainCount > 0 ? "located " : ""}financing record{r.rounds === 1 ? "" : "s"}{r.count > r.rounds ? ` · ${r.count - r.rounds} award` : ""}</div>
                        {r.uncertainRounds > 0 && <div className="mt-1 text-[12px] leading-snug text-muted">
                          Window allocation unknown · {r.uncertainUsd > 0 ? `${disclosedAmountLabel(r.uncertainUsd)} across ` : ""}{r.uncertainRounds} period-level record{r.uncertainRounds === 1 ? "" : "s"}
                        </div>}
                        {r.uncertainCount > r.uncertainRounds && <div className="mt-1 text-[12px] leading-snug text-muted">{r.uncertainCount - r.uncertainRounds} period-level award{r.uncertainCount - r.uncertainRounds === 1 ? " overlaps" : "s overlap"} · window timing unknown</div>}
                      </>
                    ) : (
                      <>
                        <div className="tnum text-[15px] font-semibold">{r.count}{r.usd > 0 && <span className="ml-1 text-[12px] font-medium text-muted">· {fmtUsd(r.usd)} transaction value</span>}</div>
                        <div className="text-[12px] leading-snug text-muted">{r.breakdown || "—"}</div>
                        {r.uncertainCount > 0 && <div className="mt-1 text-[12px] leading-snug text-muted">{r.uncertainCount} period-level record{r.uncertainCount === 1 ? " overlaps" : "s overlap"} · window timing unknown</div>}
                      </>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </aside>
        ) : (
          <div className="relative hidden w-3 shrink-0 border-l border-border lg:block">{foldHandle(false)}</div>
        )}
      </div>

      {pillTip && (
        <div className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-md bg-foreground px-2 py-1 text-[12px] font-medium text-background shadow-lg" style={{ left: pillTip.x, top: pillTip.y }}>{pillTip.text}</div>
      )}

      {tip && (
        <div id={`${filterId}-detail`} role="tooltip" data-milestone-detail className={`pointer-events-none fixed z-50 w-72 -translate-x-1/2 rounded-xl bg-foreground p-3 shadow-2xl ${tip.below ? "" : "-translate-y-full"}`} style={{ left: tip.x, top: tip.y }}>
          <div className="mb-1 flex items-center gap-2">
            <FirmLogo src={tip.m.logo} name={tip.m.company} size={18} />
            <span className="text-[13px] font-semibold text-background">{tip.m.company}</span>
            <span className="ml-auto flex items-center gap-1">
              <span className="rounded-full bg-background/15 px-1.5 py-0.5 text-[12px] font-semibold text-background/80">{(tip.m as { scope?: string }).scope === "bci" ? "BCI" : "Neuro"}</span>
              <span className="rounded-full px-1.5 py-0.5 text-[12px] font-semibold text-background/90" style={{ background: stageColor(tip.m.stage) }}>{tip.m.stage}</span>
            </span>
          </div>
          <div className="tnum text-[12px] font-medium text-background/90">
            {capitalActivityLabel(tip.m)}
            <span className="text-background/60">{" · "}{milestoneDateLabel(tip.m)}</span>
          </div>
          {tip.m.capitalTreatment && <div className="mt-1 text-[12px] font-medium text-background/90">
            {tip.m.amountUsdM !== null && <p>Disclosed amount · {disclosedAmountLabel(tip.m.amountUsdM)}</p>}
            <p>{capitalExclusionLabel(tip.m, "financing totals")}</p>
          </div>}
          {expandActivity(tip.m.activity).filter(([, ex]) => ex).length > 0 && (
            <div className="mt-1 text-[12px] leading-snug text-background/60">{expandActivity(tip.m.activity).filter(([, ex]) => ex).map(([tok, ex]) => `${tok} — ${ex}`).join(" · ")}</div>
          )}
          {tip.m.fx && <div className="mt-1.5 text-[12px] leading-relaxed text-background/75">{formatFundingFxBasis(tip.m.fx)}</div>}
          <div className="mt-1.5 text-[12px] leading-relaxed text-background/75">{tip.m.note ?? "Details unavailable."}</div>
          {tip.m.sourceUrl && <div className="mt-1.5 text-[12px] font-medium text-background/50">Open source ↗</div>}
        </div>
      )}
    </div>
  );
}

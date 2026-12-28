"use client";

import { GraphExportContext } from "@/components/graph-export-context";
import { useGraphHref } from "@/components/field-velocity-route-context";
import { useMetricPreviewSpace } from "./use-metric-preview-space";
import { useMetricPreviewWidth } from "./use-metric-preview-width";

import { updateStandaloneChartUrl } from "@/lib/standalone-chart-state";
import { fieldVelocityGraph, canonicalPerformanceAnchor } from "@/data/field-velocity-links";

import React, { useId, useLayoutEffect, useRef, useState, useContext, useSyncExternalStore } from "react";
import { recordingViewQuery, recordingViewToken, type RecordingViewId } from "@/lib/recording-view";
import { ChartModal } from "@/components/chart-modal";
import { ChartCommentsAvailability } from "@/components/comments/chart-comments";
import { ChartShare } from "@/components/chart-share";
import { EmptySeries, SeriesButton, toggleSeries } from "@/components/exploration-legend";
import { ChartExplorationContext } from "@/components/chart-exploration-context";
import { ChartActions } from "@/components/chart-actions";
import { PointTooltip, usePointTooltip } from "@/components/point-source-tooltip";
import { DraftChartShare } from "@/components/draft-chart-share";
import { useExtrapolationMotion } from "@/components/use-extrapolation-motion";
import { usePreviewFont } from "@/components/use-preview-font";
import { ChartYearGuides, annualDateYears } from "@/components/chart-year-guides";
import { CHART_CATEGORICAL_PALETTE, CHART_PRESENTATION, CHART_STROKES, CHART_TRACK_COLORS } from "@/lib/chart-presentation";
import type { PerformanceData } from "@/lib/field-velocity/performance";
import { HISTORICAL_RECORDING, HISTORICAL_RECORDING_FIT, HISTORICAL_RECORDING_FIT_NOTE, HISTORICAL_RECORDING_SOURCE, historicalYearDate } from "@/data/historical-recording";
import { recordingViewCsv } from "@/lib/recording-source-export";
import type { HistoricalLogFit } from "@/lib/historical-log-fit";
import { RECORDING_VIEWS, RECORDING_CHECKED_AT, type RecordingView } from "@/data/recording-evidence";
import type { MeasurementPoint, MeasurementSeries } from "@/lib/field-velocity/schema";
import { usePerformanceHash, useChartToggle, navigatePerformance } from "@/lib/field-velocity/navigation";
import { decimalYear, extrapolationScenario, type Crossing, type ExtrapolationKind, type ExtrapolationMode, type ExtrapolationScenario } from "@/lib/extrapolation";
import { MetricCardScope } from "@/components/metric-card-scope";
import { useChartMeasure } from "@/components/chart-measure";
import { InspectorSources, ModalData, ModalReading, ModalSources, ModalTable } from "@/components/chart-modal-slots";
import { CardPngButton } from "@/components/card-png-button";
import { useCardExporting } from "@/lib/field-velocity/card-export";

const number = (value: number) => new Intl.NumberFormat("en", { maximumSignificantDigits: 7 }).format(value);
const colors = CHART_CATEGORICAL_PALETTE;
const trackColor = (id: string, index: number) => CHART_TRACK_COLORS[id] ?? colors[index % colors.length];
export function pointDate(point: MeasurementPoint) {
  return point.datePrecision === "year" ? point.date.slice(0, 4) : point.datePrecision === "month" ? point.date.slice(0, 7) : point.date;
}
export function pointValue(point: MeasurementPoint) {
  const prefix = { approximate: "Approximately ", "at-least": "At least ", "greater-than": "More than " };
  return `${point.qualifier ? prefix[point.qualifier] : ""}${number(point.value)}`;
}

type PlotPoint = { date: string; value: number; label: string; track: string; trackIndex: number; lo?: number; hi?: number; reliable?: boolean; qualifiedValueLabel?: string; sourceUrl?: string; sourceLabel?: string; sources?: readonly { url: string; label: string }[] };
export type PlotData = { xLabel?: string; title: string; unit: string; scale: "log" | "linear"; line: boolean; connectTracks?: readonly string[]; points: PlotPoint[]; tracks: { id: string; label: string }[]; recordingView?: RecordingViewId; historicalFit?: HistoricalLogFit; exportNotes?: string[]; exportCaptionNotes?: string[]; yearLabels?: boolean; exportPointKey?: {label: string; color: string}[]; exportPointKeyNote?: string };

/** Axes always use the full source set; filtering never moves an observation. */
export function chartGeometry(data: PlotData) {
  const left = 100, right = 22, top = data.historicalFit ? 48 : 28, bottom = 44, width = 720, height = 300;
  const times = data.points.map(p => Date.parse(p.date));
  const minTime = Math.min(...times), maxTime = Math.max(...times);
  const padding = Math.max((maxTime - minTime) * 0.035, 86400000 * 30);
  const values = [...data.points.flatMap(p => [p.value, ...(p.lo != null ? [p.lo] : []), ...(p.hi != null ? [p.hi] : [])]), ...(data.historicalFit?.points.map(p => p.y) ?? [])];
  const minValue = Math.min(...values), maxValue = Math.max(...values);
  const low = Math.floor(Math.log10(Math.max(minValue, Number.MIN_VALUE))), high = Math.max(low + 1, Math.ceil(Math.log10(maxValue)));
  const magnitude = 10 ** Math.floor(Math.log10(maxValue / 4));
  const step = Math.ceil(maxValue / 4 / magnitude) * magnitude;
  const ticks = data.scale === "log" ? Array.from({ length: high - low + 1 }, (_, i) => 10 ** (low + i)) : [0, 1, 2, 3, 4].map(i => i * step);
  const x = (date: string) => left + (Date.parse(date) - minTime + padding) / (maxTime - minTime + 2 * padding) * (width - left - right);
  const y = (value: number) => top + (1 - (data.scale === "log" ? (Math.log10(value) - low) / (high - low) : value / (step * 4))) * (height - top - bottom);
  return { width, height, left, right, top, bottom, minTime, maxTime, ticks, x, y };
}

/** Interior multiples of five, kept clear of the two endpoint labels. */
export function fiveYearLabels(first: number, last: number) {
  if (last - first < 12) return [];
  const years: number[] = [];
  for (let year = Math.ceil((first + 3) / 5) * 5; year <= last - 3; year += 5) years.push(year);
  return years;
}

/** Round calendar intervals for the fixed full-chart frame; endpoints keep their space. */
function calendarYearLabels(g: Pick<ReturnType<typeof chartGeometry>, "minTime" | "maxTime" | "x" | "left" | "right" | "width">) {
  const first = new Date(g.minTime).getUTCFullYear(), last = new Date(g.maxTime).getUTCFullYear();
  if (last - first < 2) return [];
  const targetStep = (last - first) / 6;
  const magnitude = 10 ** Math.floor(Math.log10(targetStep));
  const step = Math.max(1, [1, 2, 5, 10].find(multiplier => multiplier * magnitude >= targetStep)! * magnitude);
  const years: number[] = [];
  for (let year = Math.ceil((first + 1) / step) * step; year < last; year += step) {
    const date = `${year}-01-01`, x = g.x(date);
    // Reserve a full endpoint plus half a centered four-digit label and a gap,
    // including at the existing 560px internal plot minimum. Do not move marks.
    if (Date.parse(date) > g.minTime && Date.parse(date) < g.maxTime && x - g.left >= 64 && g.width - g.right - x >= 64) years.push(year);
  }
  return years;
}

/** A compact coordinate frame keeps card ticks readable without changing full-chart geometry. */
function compactChartGeometry(data: PlotData, extraHeight = 0, width = 360) {
  const full = chartGeometry(data);
  const height = (data.historicalFit ? 144 : 160) + extraHeight, left = 64, right = 16, top = data.historicalFit ? 48 : 30, bottom = 44;
  return { ...full, width, height, left, right,
    x: (date: string) => left + (full.x(date) - full.left) / (full.width - full.left - full.right) * (width - left - right),
    y: (value: number) => top + (full.y(value) - full.top) / (full.height - full.top - full.bottom) * (height - top - bottom),
  };
}

/** Opt-in geometry only; the original geometry above remains the off-state path. */
function extrapolationGeometry(data: PlotData, scenario: ExtrapolationScenario) {
  const width = 720, height = 380, left = 100, right = 22, top = 56, bottom = 50;
  const years = data.points.map(p => decimalYear(p.date)).filter(Number.isFinite);
  const minYear = years.length ? Math.min(...years) : scenario.horizon - 10;
  const maxYear = Math.max(minYear + 1, scenario.horizon);
  const padding = Math.max((maxYear - minYear) * .035, 1 / 12);
  const values = data.points.flatMap(p => [p.value, p.lo, p.hi]).filter((v): v is number => v != null && Number.isFinite(v) && v > 0);
  const low = Math.floor(Math.log10(Math.min(...values, ...scenario.targets.map(t => t.value))));
  const high = Math.max(low + 1, Math.ceil(Math.log10(Math.max(...values, ...scenario.targets.map(t => t.value)))));
  const tickStep = high - low > 8 ? 2 : 1;
  const ticks = Array.from({ length: Math.floor((high - low) / tickStep) + 1 }, (_, i) => 10 ** (low + i * tickStep));
  const xYear = (year: number) => left + (year - minYear + padding) / (maxYear - minYear + 2 * padding) * (width - left - right);
  const y = (value: number) => top + (1 - (Math.log10(value) - low) / (high - low)) * (height - top - bottom);
  const yearStep = maxYear - minYear > 100 ? 20 : 10;
  const firstTick = Math.ceil(minYear / yearStep) * yearStep;
  const yearTicks = Array.from({ length: Math.floor((maxYear - firstTick) / yearStep) + 1 }, (_, i) => firstTick + i * yearStep);
  return { width, height, left, right, ticks, x: (date: string) => xYear(decimalYear(date)), xYear, y, yearTicks, minTime: Date.UTC(Math.floor(minYear), 0, 1), maxTime: Date.UTC(maxYear, 0, 1) };
}

function crossingLabel(crossing: Crossing, kind: ExtrapolationKind) {
  const scope = kind === "hours" ? "TUSZ corpus-only · " : "Historical continuation · ";
  switch (crossing.status) {
    case "in-range": return `${scope}≈${Math.round(crossing.year)}`;
    case "beyond-range": return `${scope}beyond 2200 display range`;
    case "already-reached": return `${scope}at or below last source value`;
    case "no-crossing": return `${scope}above the continued plateau`;
    case "unavailable": return "Crossing estimate unavailable";
  }
}

function ExtrapolationNotes({ scenario }: { scenario: ExtrapolationScenario }) {
  return <section className="pc-extrapolation-notes" data-extrapolation-summary="true" aria-label="Extrapolation methodology and limitations">
    <h4>{scenario.kind === "neurons" ? "Historical exponential continuation" : "TUSZ corpus-only scenario"}</h4>
    <p>Illustrative continuation under stated assumptions. Dashed lines show model output beyond the historical observations.</p>
    {scenario.fit ? scenario.mode === "plateau" ? <p>The plateau scenario continues the last three equal release totals at 1,074 hours, below both higher thresholds.</p> : <p>Doubling time ≈{scenario.fit.doublingYears.toFixed(1)} years, {scenario.mode === "literature" ? "assumed from the literature, compared against" : "fitted to"} {scenario.fit.observationCount} selected points. {scenario.mode === "literature" ? "The separate 7-year literature rate is an assumed comparison." : "The fit uses the natural log of each value against decimal year."} The continuation starts at the last observed value.</p> : <p>A fit requires comparable observations at three or more distinct dates, positive finite values and a positive growth rate. The selected data fall short of these requirements.</p>}
    {scenario.kind === "neurons" ? <p>These historical electrical records cover multiple species and end in 2014. {scenario.mode === "literature" ? <a href="https://stevenson.lab.uconn.edu/scaling/" target="_blank" rel="noreferrer">7-year literature pace source ↗</a> : "This rate is fitted to the selected historical points."} Matching a neuron count establishes count equivalence alone. The spatial and temporal coverage required for successful whole-brain live simultaneous recording, and its feasibility, remain unverified.</p> : <>
      <p>The fit uses the 8 full TUSZ release totals from 2017–2020 as separate, overlapping corpus snapshots, including unchanged plateaus. The plateau scenario uses the last three equal release totals. Both scenarios are limited to TUSZ; other datasets, including the nonhuman-primate POYO training corpus, remain separate.</p>
      <p>The worldwide human-data arrival date remains unknown. These reference milestones describe human-data scale; worldwide totals remain unverified by the selected datasets. The article goal is 100 million hours; the separate milestone is 100,000 hours.</p>
    </>}
    <ul className="pc-target-summary">{scenario.targets.map(target => <li key={target.id}>
      <span>{target.label}</span><strong data-crossing-label={target.id}>{crossingLabel(target.crossing, scenario.kind)}</strong>
      {target.sourceUrl && <a href={target.sourceUrl} target="_blank" rel="noreferrer">{target.sourceLabel} ↗</a>}
    </li>)}</ul>
    <p>{scenario.kind === "neurons" ? "Target counts are approximate reference assumptions. " : "Worldwide data availability, quality, access and unique subject-hours remain unverified by this corpus history. "}Long extrapolations are highly sensitive to the selected historical window. Their uncertainty is unquantified; the display ends at 2200.</p>
  </section>;
}

function CurvePlot({ data, compact = false, extrapolation, shareAnchor, intro, inspectOnActivate = false }: { data: PlotData; compact?: boolean; extrapolation?: ExtrapolationKind; shareAnchor?: string; intro?: React.ReactNode; inspectOnActivate?: boolean }) {
  const exploration = useContext(ChartExplorationContext);
  const interactive = !compact && !!exploration && !!data.recordingView;
  const hidden = interactive ? exploration.settings.hidden ?? [] : [];
  const measurementVisible = !data.recordingView || !hidden.includes(data.recordingView);
  const plotRef = useRef<HTMLDivElement>(null);
  const previewWidth = useMetricPreviewWidth(plotRef, compact);
  const previewExtra = useMetricPreviewSpace(plotRef, compact, previewWidth);
  const scrollRef = useRef<HTMLDivElement>(null);
  const singleObservation = data.points.length === 1;
  useLayoutEffect(() => {
    if (!inspectOnActivate || !scrollRef.current) return;
    const viewport = scrollRef.current;
    // Reveal the sole source mark in a narrow horizontal viewport, without
    // selecting it, moving its coordinates, or changing the exported SVG.
    if (!singleObservation) { viewport.scrollLeft = 0; return; }
    const reveal = () => { if (viewport.clientWidth) viewport.scrollLeft = Math.max(0, (viewport.scrollWidth - viewport.clientWidth) / 2); };
    reveal();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(reveal);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [inspectOnActivate, singleObservation, data.title]);
  const [track, setTrack] = useState("");
  const [localExtrapolate, setLocalExtrapolate] = useChartToggle(!compact && extrapolation ? shareAnchor : undefined);
  const controlledExtrapolation = !compact && !!extrapolation && !!exploration;
  const extrapolate = controlledExtrapolation ? !!exploration.settings.extrapolate : localExtrapolate;
  const setExtrapolate = (change: (current: boolean) => boolean) => {
    if (controlledExtrapolation) exploration.update({ extrapolate: change(extrapolate) });
    else setLocalExtrapolate(change);
  };
  const [mode, setMode] = useState<ExtrapolationMode>("historical");
  // Validate against the visible source set so measurement/track changes clear
  // stale inspection without remounting the native selector.
  const tooltip = usePointTooltip(data.points.filter(point => measurementVisible && (!track || point.track === track)));
  const active = tooltip.active;
  const extrapolationHint = useId();
  const progress = useExtrapolationMotion(!compact && !!extrapolation && extrapolate);
  const scenario = !compact && (extrapolate || progress > 0) && extrapolation ? extrapolationScenario(extrapolation, data.points, track, mode) : null;
  // Filtering suppresses unsupported model output, but never moves source markers.
  const future = scenario && extrapolation ? extrapolationGeometry(data, extrapolationScenario(extrapolation, data.points, "", mode)) : null;
  const original = compact ? compactChartGeometry(data, previewExtra, previewWidth) : chartGeometry(data);

  const mix = (from: number, to: number) => progress === 0 ? from : progress === 1 ? to : from + (to - from) * progress;
  const g = !future || progress === 0 ? original : progress === 1 ? future : {
    ...original,
    height: mix(original.height, future.height),
    x: (date: string) => mix(original.x(date), future.x(date)),
    y: (value: number) => mix(original.y(value), future.y(Math.max(value, future.ticks[0]))),
  };
  const moving = !!future && progress < 1;
  // Share the existing typography observer; full-chart marks also need the
  // fitted screen scale when the modal's max-height letterboxes its SVG.
  const { ref: presentationRef, fontSize: previewFontSize, unitsPerPixel } = usePreviewFont(g.width, true, g.height);
  // Values outside the old domain enter at its edge, not millions of SVG units away.
  const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
  const enteringY = (value: number) => future ? mix(clamp(original.y(value), 28, original.height - 44), future.y(value)) : original.y(value);
  const enteringX = (year: number) => {
    const whole = Math.floor(year);
    const time = Date.UTC(whole, 0, 1) + (year - whole) * (Date.UTC(whole + 1, 0, 1) - Date.UTC(whole, 0, 1));
    return future ? mix(clamp(original.x(new Date(Math.round(time)).toISOString()), g.left, g.width - g.right), future.xYear(year)) : g.left;
  };
  const ticks = moving && future ? [...new Set([...original.ticks, ...future.ticks])].sort((a, b) => a - b) : g.ticks;
  // Let new ticks separate before revealing labels that enter at the same edge.
  const tickReveal = Math.max(0, (progress - .4) / .6);
  const tickOpacity = (tick: number) => !moving || !future ? undefined : original.ticks.includes(tick) ? (future.ticks.includes(tick) ? 1 : 1 - progress) : tickReveal;
  const tickY = (tick: number) => original.ticks.includes(tick) ? g.y(tick) : enteringY(tick);
  const reveal = Math.max(0, (progress - .75) / .25);
  const scale = scenario ? "log" : data.scale;
  const points = data.points.filter(p => measurementVisible && (!track || p.track === track));
  const historicalYears = data.historicalFit ? Array.from({length: 8}, (_, i) => 1960 + i * 10).filter(year => year >= new Date(g.minTime).getUTCFullYear() + 8 && year <= new Date(g.maxTime).getUTCFullYear() - 8) : [];
  const recordingDateTicks = inspectOnActivate && !data.historicalFit ? [...new Set([g.minTime, g.maxTime])].map(time => ({
    date: new Date(time).toISOString(),
    label: g.minTime !== g.maxTime && new Date(g.minTime).getUTCFullYear() === new Date(g.maxTime).getUTCFullYear()
      ? new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric", timeZone: "UTC" }).format(time)
      : String(new Date(time).getUTCFullYear()),
  })) : null;
  const connectedTracks = data.connectTracks ?? (data.line ? data.tracks.map(track => track.id) : []);
  const connections = data.tracks.filter(track => connectedTracks.includes(track.id)).map(track => ({
    id: track.id,
    points: points.filter(point => point.track === track.id && point.reliable !== false).sort((a, b) => Date.parse(a.date) - Date.parse(b.date)),
  })).filter(series => series.points.length > 1);
  // Drag-to-measure on connected series in the expanded chart; off while a model continuation is shown.
  const yearOnly = data.points.every(point => point.date.endsWith("-01-01"));
  const measure = useChartMeasure({
    svgRef: presentationRef, enabled: !compact && !scenario && connections.length > 0,
    frame: { left: g.left, right: g.width - g.right, top: g.y(g.ticks.at(-1)!), bottom: g.y(g.ticks[0]) },
    unit: ` ${data.unit}`,
    series: connections.map(series => {
      const track = data.tracks.find(item => item.id === series.id)!;
      return { id: series.id, name: track.label, color: trackColor(track.id, data.tracks.indexOf(track)),
        points: points.filter(point => point.track === series.id).sort((a, b) => Date.parse(a.date) - Date.parse(b.date)).map(point => ({
          x: g.x(point.date), y: g.y(point.value), value: point.value, year: Number(point.date.slice(0, 4)),
          label: yearOnly ? point.date.slice(0, 4) : point.date.slice(0, 10),
        })) };
    }),
  });
  const clusters: PlotPoint[][] = [];
  for (const point of points) {
    const group = clusters.find(c => Math.abs(g.x(c[0].date) - g.x(point.date)) < 12 && Math.abs(g.y(c[0].value) - g.y(point.value)) < 12);
    if (group) group.push(point); else clusters.push([point]);
  }
  return <>
    {!compact && shareAnchor && <ChartActions anchor={shareAnchor} title={data.title}><ChartShare key={inspectOnActivate ? data.title : undefined} anchor={shareAnchor} title={data.title} disabled={moving} getChart={() => {
      const root = plotRef.current!;
      const detail = root.closest(".pc-detail")!;
      return { svg: root.querySelector("svg")!, title: data.title, anchor: shareAnchor, recordingView: data.recordingView, captionNotes: data.exportCaptionNotes, pointKey: data.exportPointKey, pointKeyNote: data.exportPointKeyNote,
        legend: [...data.tracks.filter(t => !track || t.id === track).map(t => ({ label: t.label, color: trackColor(t.id, data.tracks.indexOf(t)) })), ...(data.historicalFit ? [{ label: `Historical fit · N=${data.historicalFit.n} · R²(log10)=${data.historicalFit.rSquaredLog10!.toFixed(3)} · doubling ≈${data.historicalFit.doublingYears!.toFixed(1)} y`, color: colors[1], marker: "line" as const }] : [])],
        notes: [
          ...(data.exportNotes ?? []),
        ...points.flatMap(point => point.qualifiedValueLabel ? [point.qualifiedValueLabel] : []),
          ...Array.from(detail.querySelectorAll(".pc-methodology > p:first-of-type, .pc-caveat"), node => node.textContent ?? ""),
          ...Array.from(detail.querySelectorAll(".pc-methodology dl > div"))
            .filter(node => !track || node.querySelector("dt")?.textContent === data.tracks.find(t => t.id === track)?.label)
            .map(node => `${node.querySelector("dt")?.textContent}: ${node.querySelector("dd")?.textContent}`),
          data.connectTracks ? "Lines connect successive reliable observations within the same measurement series." : data.line ? "Lines connect selected frontier checkpoints." : "Separate source observations; overlapping markers retain their coordinates.",
          ...(data.points.some(p => p.lo != null) ? ["Whiskers: source intervals. Hollow markers: under-indexed observations."] : []),
          ...(scenario ? [`Scenario: ${root.querySelector<HTMLSelectElement>("[data-scenario-select]")?.selectedOptions[0]?.textContent ?? mode}. Illustrative continuation under stated assumptions.`,
            ...Array.from(root.querySelectorAll(".pc-scenario-warning, .pc-extrapolation-notes > p, .pc-fit-diagnostics > strong, .pc-fit-diagnostics > span"), node => node.textContent ?? "")] : []),
          `Sources: ${Array.from(detail.querySelectorAll(".pc-sources a"), node => node.textContent?.replace(/ ↗$/, "")).join("; ") || [...new Set(data.points.map(p => p.label.split(". ").at(-1)))].join("; ")}`,
        ],
      };
    }} /></ChartActions>}
    {intro}
    <div ref={plotRef} className={compact ? "pc-preview" : "pc-plot"} data-extrapolation={scenario ? "on" : undefined}>
    {!compact && extrapolation && <div className="pc-extrapolation-control">
      <button type="button" role="switch" aria-checked={extrapolate} aria-describedby={extrapolationHint} onClick={() => setExtrapolate(on => !on)}>
        <span className="pc-switch-track" aria-hidden="true" /><span>Extrapolation</span><span className="pc-switch-state" aria-hidden="true">{extrapolate ? "On" : "Off"}</span>
      </button>
      <span id={extrapolationHint} className="pc-extrapolation-hint">
        <span aria-hidden={extrapolate} style={{ visibility: extrapolate ? "hidden" : "visible" }}>Off by default · original observations and axes</span>
        <span aria-hidden={!extrapolate} style={{ visibility: extrapolate ? "visible" : "hidden" }}>{extrapolation === "hours" ? "Axis switched from linear to log · targets span 100 million hours" : "Conditional model · expanded time range"}</span>
      </span>
    </div>}
    {!compact && !controlledExtrapolation && data.tracks.length > 1 && <label className="pc-track-select">Dataset / track
      <select value={track} onChange={e => setTrack(e.target.value)}>
        <option value="">All tracks</option>
        {data.tracks.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
      </select>
      <span>Isolate a track · axes stay fixed</span>
    </label>}
    <div ref={scrollRef} className="pc-chart-scroll" data-motion={moving || undefined} style={moving ? {
      "--pc-chart-min-width": `${mix(560, 720)}px`,
      "--pc-chart-max-height": `calc(410px + ${progress} * max(0px, 100vw - 410px))`,
    } as React.CSSProperties : undefined} role={compact ? undefined : "region"} aria-label={compact ? undefined : `${data.title} chart`} tabIndex={compact ? undefined : 0}>
      <svg ref={presentationRef} data-metric-preview-extra={compact ? previewExtra / unitsPerPixel : undefined} style={{ fontSize: previewFontSize }} data-export-font-size={CHART_PRESENTATION.labelFontSize} viewBox={`0 0 ${g.width} ${g.height}`} aria-hidden={compact || undefined} role={compact ? undefined : "img"} aria-label={compact ? undefined : `${data.title}. ${scale} ${data.unit} axis. ${data.connectTracks ? "Lines connect successive reliable observations within each measurement series." : data.line ? "Historical frontier checkpoints." : "Separate source observations."}${scenario ? " Dashed lines show a conditional extrapolation with reference targets." : ""}`}>
        <text x={0} y={compact ? Math.max(16, previewFontSize * 1.2) : 16}>{compact && data.historicalFit ? "Neurons · log" : `${data.unit} · ${scale} scale`}</text>
        <ChartYearGuides years={data.historicalFit ? historicalYears : annualDateYears(original.minTime, original.maxTime)} x={year => g.x(`${year}-01-01`)} top={g.y(g.ticks.at(-1)!)} bottom={g.y(g.ticks[0])} />
        {ticks.map(tick => <g key={tick} opacity={tickOpacity(tick)}>
          <line className="pc-gridline" x1={g.left} x2={g.width - g.right} y1={tickY(tick)} y2={tickY(tick)} stroke="var(--border)" {...CHART_STROKES.grid} strokeDasharray="3 5" />
          <text x={g.left - 9} y={tickY(tick) + 4} textAnchor="end">{scenario || compact ? new Intl.NumberFormat("en", { notation: "compact", maximumSignificantDigits: 3 }).format(tick) : number(tick)}</text>
        </g>)}
        {measurementVisible && data.historicalFit && <g data-historical-fit>
          <polyline points={data.historicalFit.points.map(p => `${g.x(historicalYearDate(p.x))},${g.y(p.y)}`).join(" ")} fill="none" stroke={colors[1]} {...CHART_STROKES.fit} />
          <text data-historical-fit-label x={compact ? 0 : g.left} y={g.y(g.ticks.at(-1)!) - 12 * unitsPerPixel} textAnchor="start" fill={colors[1]} stroke="var(--surface)" strokeWidth={3} paintOrder="stroke">{compact ? "≈" : "Fit · ≈"}{data.historicalFit.doublingYears!.toFixed(1)}{compact ? " y/2×" : " y doubling"}</text>
        </g>}
        {connections.map(series => <polyline key={series.id} data-curve-series={series.id} data-frontier-line={data.line || undefined} points={series.points.map(p => `${g.x(p.date)},${g.y(p.value)}`).join(" ")} fill="none" stroke={trackColor(series.points[0].track, series.points[0].trackIndex)} {...CHART_STROKES.series} pointerEvents="none" />)}
        {scenario && future && <g className="pc-extrapolation-overlay" opacity={moving ? reveal : undefined}>
          {scenario.targets.map(target => <g key={target.id}>
            <line data-target-line={target.id} x1={g.left} x2={g.width - g.right} y1={enteringY(target.value)} y2={enteringY(target.value)} stroke="var(--muted)" {...CHART_STROKES.reference} strokeDasharray="4 4" />
            <text className="pc-target-label" x={g.left + 8} y={enteringY(target.value) - 25}>
              <tspan x={g.left + 8}>{target.label}</tspan>
              <tspan x={g.left + 8} dy={15}>{crossingLabel(target.crossing, scenario.kind)}</tspan>
            </text>
          </g>)}
          {scenario.samples.length > 0 && <polyline data-extrapolation-line={scenario.kind} points={scenario.samples.map(p => `${enteringX(p.year)},${enteringY(p.value)}`).join(" ")} fill="none" stroke="var(--accent)" {...CHART_STROKES.fit} strokeDasharray="8 5" />}
        </g>}
        {points.filter(p => p.lo != null && p.hi != null).map(p => <line key={`interval:${p.date}`} data-confidence={compact ? undefined : p.date} x1={g.x(p.date)} x2={g.x(p.date)} y1={g.y(p.lo!)} y2={g.y(p.hi!)} stroke="var(--accent)" {...CHART_STROKES.interval} opacity={.4} />)}
        {points.map((p, i) => <circle key={`${p.track}:${p.date}:${i}`} data-curve-point={compact ? undefined : `${p.track}:${p.date}`} data-value={compact ? undefined : p.value} cx={g.x(p.date)} cy={g.y(p.value)} r={(compact ? CHART_PRESENTATION.previewRadius : CHART_PRESENTATION.expandedRadius) * unitsPerPixel} data-under-indexed={p.reliable === false || undefined} fill={p.reliable === false ? "var(--surface)" : trackColor(p.track, p.trackIndex)} stroke={p.reliable === false ? trackColor(p.track, p.trackIndex) : "var(--surface)"} strokeWidth={CHART_PRESENTATION.markerStrokeWidth} vectorEffect="non-scaling-stroke"
          data-export-r={CHART_PRESENTATION.expandedRadius} tabIndex={compact ? undefined : 0} role={compact ? undefined : inspectOnActivate ? "button" : "img"} aria-label={compact ? undefined : p.label}
          {...(!compact ? tooltip.pointProps(p) : {})} />)}
        {measure.marks}
        {!compact && !data.historicalFit && clusters.filter(c => c.length > 1).map(c => <text key={`${c[0].track}:${c[0].date}`} x={Math.min(g.width - 100, g.x(c[0].date))} y={g.y(c[0].value) + 20}>{c.length} checkpoints</text>)}
        {moving && future ? <>
          <text x={mix(g.left, future.x(new Date(original.minTime).toISOString().slice(0, 10)))} y={g.height - 20} opacity={1 - progress}>{new Date(original.minTime).getUTCFullYear()}</text>
          <text x={mix(g.width - g.right, future.x(new Date(original.maxTime).toISOString().slice(0, 10)))} y={g.height - 20} textAnchor="end" opacity={1 - progress}>{new Date(original.maxTime).getUTCFullYear()}</text>
          {future.yearTicks.map(year => <text key={year} x={enteringX(year)} y={g.height - 20} textAnchor="middle" opacity={tickReveal}>{year}</text>)}
        </> : future ? future.yearTicks.map(year => <text key={year} x={future.xYear(year)} y={g.height - 20} textAnchor="middle">{year}</text>) : recordingDateTicks ? recordingDateTicks.map(tick => <text key={tick.date} x={g.x(tick.date)} y={g.height - 20} textAnchor="middle">{tick.label}</text>) : <>
          <text x={g.left} y={g.height - 20}>{new Date(g.minTime).getUTCFullYear()}</text>
          {/* Full charts label round calendar intervals; specialized historical/citation axes retain their ticks. */}
          {!compact && (data.historicalFit ? historicalYears : data.yearLabels ? fiveYearLabels(new Date(g.minTime).getUTCFullYear(), new Date(g.maxTime).getUTCFullYear()) : calendarYearLabels(g)).map(year => <text key={year} data-year-label={year} x={g.x(`${year}-01-01`)} y={g.height - 20} textAnchor="middle">{year}</text>)}
          <text x={g.width - g.right} y={g.height - 20} textAnchor="end">{new Date(g.maxTime).getUTCFullYear()}</text>
        </>}
        {!compact && <text x={0} y={g.height - 3} textAnchor="start">{scenario ? "Year · historical observations + conditional continuation" : (data.xLabel ?? (data.line ? "Year · historical frontier" : "Date · source basis varies"))}</text>}
      </svg>
    </div>
    {measure.readout}{measure.hint}
    {compact && <span className="pc-preview-axis">{data.xLabel ?? (data.line ? "Year · historical frontier" : "Date · source basis varies")}</span>}
    {!compact && <PointTooltip {...tooltip.tooltipProps}>{active && <>
      <p data-point-description>{active.label}</p>
      {active.sourceUrl && <a href={active.sourceUrl} target="_blank" rel="noreferrer">{active.sourceLabel} ↗</a>}
      {active.sources?.map(source => <p key={source.url}><a href={source.url} target="_blank" rel="noreferrer">{source.label} ↗</a></p>)}
    </>}</PointTooltip>}
    {!compact && measurementVisible && data.historicalFit && <div className="pc-chart-note" data-historical-fit-diagnostics>
      <p>{data.historicalFit.n} selected papers · 1957–2022 · R²(log10)={data.historicalFit.rSquaredLog10!.toFixed(3)} · doubling ≈{data.historicalFit.doublingYears!.toFixed(1)} years.</p>
      <details><summary>Fit method &amp; selected inputs</summary><p>{HISTORICAL_RECORDING_FIT_NOTE}</p></details>
    </div>}
    {!compact && <p className="pc-chart-note">{data.line ? "Lines connect selected frontier checkpoints." : data.connectTracks?.length ? "Lines connect successive reliable observations within each measurement series; other source observations remain separate." : "Separate source observations; overlapping markers retain their coordinates."}</p>}
    {!compact && <ul className="pc-legend">{data.tracks.map((t, i) => {
      const key = <><span aria-hidden="true" style={{ background: trackColor(t.id, i) }} />{t.label}</>;
      return <li key={t.id}>{interactive ? <SeriesButton id={t.id} visible={measurementVisible} toggle={() => {
        tooltip.clear(); exploration.update({ hidden: toggleSeries(hidden, t.id) });
      }}>{key}</SeriesButton> : key}</li>;
    })}</ul>}
    {interactive && !measurementVisible && <EmptySeries reset={() => exploration.update({ hidden: [] })} />}
    {extrapolate && scenario && <>
      <p className="pc-scenario-warning" data-scenario-warning="true">{scenario.kind === "neurons" ? "Historical records end in 2014. Whole-brain live recording feasibility remains unverified by neuron-count equivalence." : "TUSZ corpus-only scenario. The last three releases stay at 1,074 h; the expansion scenario assumes earlier growth resumes indefinitely."}</p>
      {!controlledExtrapolation && <label className="pc-track-select pc-scenario-select">Growth scenario
        <select data-scenario-select="true" aria-label="Growth scenario" value={mode} onChange={e => setMode(e.target.value as ExtrapolationMode)}>
          <option value="historical">{scenario.kind === "neurons" ? "Full-history fit · 1957–2014" : "Expansion resumes"}</option>
          {scenario.kind === "neurons" ? <><option value="recent">Later-history fit · 1991–2014</option><option value="literature">Literature pace · 7-year doubling</option></> : <option value="plateau">Latest plateau continues · no growth</option>}
        </select>
        <span>Alternative growth assumptions</span>
      </label>}
      {scenario.fit && <div className="pc-fit-diagnostics" data-fit-diagnostics="true" role="status">
        <strong>R² (log, anchored scenario): {scenario.fit.anchoredRSquared == null ? "N/A — constant values" : scenario.fit.anchoredRSquared.toFixed(3)}</strong>
        <span>{scenario.fit.observationCount} observations · {Math.floor(scenario.fit.firstYear)}–{Math.floor(scenario.fit.anchor.year)}</span>
        <details><summary>How to read the fit</summary>
          <p>R² measures fit to historical values in log space. Forecast confidence and target probabilities remain unestimated. The anchored scenario is evaluated against the same historical window.</p>
          <p>{scenario.fit.rSquared == null ? "Unconstrained ordinary least squares (OLS) R² is unavailable for an assumed literature pace or a constant-value plateau." : `Unconstrained historical log-linear fit R²: ${scenario.fit.rSquared.toFixed(3)}. Its slope is retained, but the dashed continuation is re-anchored at the latest observation; the two R² values therefore differ.`} Prediction uncertainty is unquantified.</p>
        </details>
      </div>}
    </>}
    {extrapolate && scenario && <ExtrapolationNotes scenario={scenario} />}
  </div></>;
}

type CurveCardProps = { id: string; title: string; previewTitle?: string; eyebrow: string; coverage: string; plot?: PlotData; children: React.ReactNode; sourceLinks?: readonly { label: string; url: string }[]; previewNote?: string; modalIntro?: React.ReactNode; modalPlot?: React.ReactNode };

export function CurveCard({ detail = false, ...props }: CurveCardProps & { detail?: boolean }) {
  return detail ? <CurveDetail {...props} /> : <CurvePreviewCard {...props} />;
}

function CurveDetail({ id, title, plot, children, modalIntro, modalPlot }: CurveCardProps) {
  return <>
    {modalPlot ?? (plot ? <CurvePlot data={plot} shareAnchor={id} intro={modalIntro} extrapolation={id === "neural-recording-hours" ? "hours" : undefined} /> : <><ChartActions anchor={id} title={title} />{modalIntro}</>)}
    {children}
  </>;
}

function CurvePreviewCard(props: CurveCardProps) {
  const { id, title, previewTitle, coverage, plot, sourceLinks, previewNote } = props;
  const ref = useRef<HTMLButtonElement>(null);
  const hash = usePerformanceHash();
  const href = useGraphHref(id);
  const open = !href && hash === `#${canonicalPerformanceAnchor(id)}`;
  const exporting = useCardExporting(id);
  const share = <DraftChartShare anchor={id} label={title} className="pc-share" />;
  return <article className="pc-card card" data-metric-tile data-performance-card={id}>
    {href ? <a href={href} data-graph-link={id} className="pc-trigger" data-metric-card-body>
      <span className="pc-card-title">{previewTitle ?? title}</span>{plot && <CurvePlot data={plot} compact />}
    </a> : <button ref={ref} type="button" className="pc-trigger" data-metric-card-body aria-haspopup="dialog" aria-expanded={open} onClick={() => navigatePerformance(id)}>
      <span className="pc-card-title">{previewTitle ?? title}</span>{plot && <CurvePlot data={plot} compact />}
    </button>}
    <div className="pc-card-share" data-metric-card-footer>
      {sourceLinks?.length ? <div className="pc-preview-sources">{sourceLinks.map(source => <a key={source.url} data-curve-source-link href={source.url} target="_blank" rel="noreferrer">{source.label} ↗</a>)}</div> : null}
      {/* Coverage stays complete; in the footer a capped preview can never clip it. */}
      <MetricCardScope><span className="pc-coverage">{coverage}</span>{previewNote && <span className="pc-preview-qualification">{previewNote}</span>}</MetricCardScope>
      {share}
      {plot && <CardPngButton anchor={id} title={title} />}
    </div>
    {!href && <ChartCommentsAvailability anchor={id} />}
    {(open || (!href && exporting)) && <ChartModal id={id} title={title} returnFocus={ref} offscreen={!open}>
      <CurveDetail {...props} />
    </ChartModal>}
  </article>;
}

export function MeasurementCard({ series, provenance, anchor = series.id, previewNote, connectTracks, detail }: { detail?: boolean; series: MeasurementSeries; provenance?: React.ReactNode; anchor?: string; previewNote?: string; connectTracks?: readonly string[] }) {
  const points = series.tracks.flatMap((t, trackIndex) => t.points.map(p => ({ ...p, track: t.id, trackIndex, qualifiedValueLabel: p.qualifier ? `${p.label}: ${pointValue(p)} ${series.unit}` : undefined, label: `${p.label}: ${pointValue(p)} ${series.unit}; ${pointDate(p)} (${p.datePrecision} precision, ${p.dateBasis}). ${p.sourceLabel}` })));
  const plot: PlotData = { title: series.title, unit: series.unit, scale: series.scale, line: false, points, tracks: series.tracks, connectTracks };
  return <CurveCard detail={detail} id={anchor} title={series.title} previewNote={previewNote} eyebrow={series.lens === "data-supply" ? "Data supply" : "Capability"} coverage={series.coverage} plot={plot}>
    <ModalReading><section className="pc-methodology" aria-label={`${series.title} definitions and methodology`}>
      <h4>Definitions &amp; methodology</h4>
      <p>{series.description}</p>
      <p className="pc-caveat">{series.caveat}</p>
      <p>Source checked {series.checkedAt}. Dates retain their stated year, month or day precision; each marker is a source observation.</p>
      <dl className="pc-track-notes">{series.tracks.map((t, index) => <div key={t.id} data-track-note><dt><span data-track-note-key aria-hidden="true" style={{ backgroundColor: trackColor(t.id, index) }} />{t.label}</dt><dd>{t.definition}</dd></div>)}</dl>
    </section></ModalReading>
    <ModalTable summary={<>Sources &amp; chart data · {points.length} observations</>}><div className="pc-table-scroll" role="region" aria-label={`${series.title} source data`} tabIndex={0}>
      <table>
        <caption>Sources &amp; chart data · {points.length} observations</caption>
        <thead><tr><th scope="col">Dataset / release</th><th scope="col">Date &amp; basis</th><th scope="col">Value ({series.unit})</th><th scope="col">Source &amp; context</th></tr></thead>
        <tbody>{series.tracks.flatMap(t => t.points.map(p => <tr key={`${t.id}:${p.date}`} data-source-observation={`${t.id}:${p.date}`}>
          <th scope="row">{p.label}<small>{t.label}</small></th>
          <td>{pointDate(p)}<small>{p.datePrecision} precision · {p.dateBasis}</small></td>
          <td className="tnum">{pointValue(p)} {series.unit}</td>
          <td><a href={p.sourceUrl} target="_blank" rel="noreferrer">{p.sourceLabel} ↗</a><p>{p.note}</p></td>
        </tr>))}</tbody>
      </table>
    </div></ModalTable>
    <InspectorSources>{series.tracks.flatMap(track => track.points.map(point => <article key={`${track.id}:${point.date}`} data-inspector-source={`${track.id}:${point.date}`}>
      <h3>{point.label}</h3><p>{pointDate(point)} · {track.label}</p>
      <a href={point.sourceUrl} target="_blank" rel="noreferrer">{point.sourceLabel} ↗</a>
    </article>))}</InspectorSources>
    {provenance && <ModalSources>{provenance}</ModalSources>}
  </CurveCard>;
}

const recordingAnchor = "simultaneously-recorded-neurons";
const recordingTitle = "Simultaneous neural recordings";
const ALL_RECORDING_VIEWS = [HISTORICAL_RECORDING, ...RECORDING_VIEWS];
function recordingPlot(view: RecordingView): PlotData {
  return {
    title: `${recordingTitle} — ${view.label}`, unit: view.unit, scale: "log", line: false,
    recordingView: view.id,
    xLabel: view.id === "historical" ? "Publication year · tracker month convention" : "Source publication / disclosure date",
    historicalFit: view.id === "historical" ? HISTORICAL_RECORDING_FIT : undefined,
    exportPointKey: view.id === "historical" ? view.points.filter(p => ["stevenson-r145", "stevenson-r154"].includes(p.id)).map(p => ({ label: `${p.label} · ${pointValue(p)} · ${p.id === "stevenson-r145" ? "isolated neonatal mouse retina" : "average units per session"}`, color: colors[0] })) : undefined,
    exportPointKeyNote: view.id === "historical" ? "Selected tracker qualifications · mixed preparations and source-defined count criteria" : undefined,
    yearLabels: view.id === "historical",
    tracks: [{ id: view.id, label: view.id === "historical" ? "Historical electrical tracker · mixed preparations · first 10 papers/count" : view.label }],
    exportCaptionNotes: [
      view.description,
      ...(view.id === "historical" ? [`Tracker selection: first 10 papers at each count · N=${HISTORICAL_RECORDING_FIT.n} · R²(log10)=${HISTORICAL_RECORDING_FIT.rSquaredLog10!.toFixed(3)} · mixed preparations. Frozen 2026-11-17; data through 2022.`] : view.points.map(p => `${p.label}: ${pointValue(p)} ${p.unit} · ${p.preparation.split(" · ")[0]} · ${pointDate(p)} (${p.dateBasis}). ${p.sourceLabel}.`)),
      view.id === "historical" ? "Original tracker criteria; preprint/final entries may overlap. Data and methods at the chart link." : `Selected individual sessions · source-specific quality criteria · source checked ${RECORDING_CHECKED_AT}. Full evidence and methods at the chart link.`,
    ],
    exportNotes: [
      ...(view.id === "historical" ? [HISTORICAL_RECORDING_FIT_NOTE, JSON.stringify(HISTORICAL_RECORDING_SOURCE)] : []),
      `Source checked ${view.id === "historical" ? "2026-11-17" : RECORDING_CHECKED_AT}. Dates identify source publication or disclosure, with the stated precision. Selected observed values.`,
      ...view.points.map(p => `${p.label}: ${pointValue(p)} ${p.unit}; ${pointDate(p)} (${p.datePrecision} precision, ${p.dateBasis}). ${p.preparation}. ${p.note} Source: ${p.sourceLabel} — ${p.sourceUrl}`),
    ],
    points: view.points.map(p => ({ ...p, date: p.plotYear == null ? p.date : historicalYearDate(p.plotYear), track: view.id, trackIndex: 0,
      label: `${p.label}: ${pointValue(p)} ${p.unit}; ${pointDate(p)} (${p.datePrecision} precision, ${p.dateBasis}). ${p.preparation}. ${p.note} ${p.sourceLabel}`,
    })),
  };
}
function subscribeRecordingView(callback: () => void) {
  const events = ["popstate", "hashchange", "atlas-performance-location"];
  events.forEach(event => window.addEventListener(event, callback));
  return () => events.forEach(event => window.removeEventListener(event, callback));
}
const recordingViewSnapshot = () => recordingViewToken(new URL(window.location.href)) ?? "historical";
function selectRecordingView(id: RecordingViewId, standalone = false) {
  let url = new URL(window.location.href);
  if (standalone && id === "historical") url.searchParams.delete(recordingViewQuery);
  else url.searchParams.set(recordingViewQuery, id);
  if (standalone) {
    url = updateStandaloneChartUrl(url, fieldVelocityGraph(recordingAnchor)!, {});
    if (url.href === window.location.href) return;
  }
  // A view change gets its own Back/Forward entry. Close must dismiss the modal,
  // not just back into its previous view; direct-link close uses the same rule.
  if (standalone && window.history.state?.atlasModalFrom) window.history.replaceState(window.history.state, "", url);
  else window.history.pushState(standalone ? window.history.state : { ...window.history.state, atlasModalFrom: null }, "", url);
  window.dispatchEvent(new Event("atlas-performance-location"));
}
function RecordingViewSelect({ viewId }: { viewId: RecordingViewId }) {
  // Read exploration at the detail mount, not the overview card that created it.
  const exploration = useContext(ChartExplorationContext);
  return <label className="pc-track-select pc-recording-view">Measurement view
    <select data-recording-view-select value={viewId} onChange={event => selectRecordingView(event.target.value as RecordingViewId, !!exploration)}>
      {ALL_RECORDING_VIEWS.map(view => <option key={view.id} value={view.id}>{view.label}</option>)}
    </select>
  </label>;
}
function RecordingCard({ historical, historicalProvenance, detail }: { detail?: boolean; historical: PerformanceData["record"]; historicalProvenance: React.ReactNode }) {
  const liveView = useSyncExternalStore(subscribeRecordingView, recordingViewSnapshot, () => "historical");
  const exportRequest = useContext(GraphExportContext);
  const viewId = exportRequest ? recordingViewToken(new URL(exportRequest.url)) ?? "historical" : liveView;
  const view = ALL_RECORDING_VIEWS.find(v => v.id === viewId)!;
  return <CurveCard detail={detail} id={recordingAnchor} title={recordingTitle} previewTitle="Neurons per experiment" eyebrow="Recording evidence"
    coverage="Historical electrical recordings · 1957–2022 · selected tracker literature."
    previewNote="Historical reported neurons per experiment · mixed preparations."
    plot={recordingPlot(HISTORICAL_RECORDING)}
    modalPlot={<div data-recording-view={view.id}>
      <CurvePlot data={recordingPlot(view)} shareAnchor={recordingAnchor} inspectOnActivate intro={
        <RecordingViewSelect viewId={view.id} />
      } />
    </div>}>
    <ModalReading><section className="pc-methodology" aria-label="Recording evidence definitions and methodology">
      <h4>Definition and methodology · {view.label}</h4>
      <p>{view.description}</p><p className="pc-caveat">{view.caveat}</p>
      <p>Dates identify source publication or disclosure, with the stated precision. Source checked {view.id === "historical" ? "2026-11-17" : RECORDING_CHECKED_AT}.</p>
      {view.id === "historical" && <p><a href={HISTORICAL_RECORDING_SOURCE.sourceUrl}>Stevenson–Kording tracker ↗</a> · <a href={HISTORICAL_RECORDING_SOURCE.producerUrl}>Pinned selection / plotting code ↗</a>. Code last updated in 2020; the separately captured live CSV includes entries through 2022.</p>}
    </section></ModalReading>
    <ModalTable summary={<>Sources &amp; chart data · {view.points.length} observations</>}>
      <a data-recording-source-csv download={`neuro-atlas-recording-${view.id}.csv`} href={`data:text/csv;charset=utf-8,${encodeURIComponent(recordingViewCsv(view, view.id === "historical" ? HISTORICAL_RECORDING_FIT : undefined))}`}>Download selected CSV</a>{" · "}
      <a data-recording-source-json download={`neuro-atlas-recording-${view.id}.json`} href={`data:application/json;charset=utf-8,${encodeURIComponent(JSON.stringify({view, ...(view.id === "historical" ? {fit:HISTORICAL_RECORDING_FIT,source:HISTORICAL_RECORDING_SOURCE} : {})},null,2))}`}>Download selected data &amp; fit JSON</a>
      <div className="pc-table-scroll" role="region" aria-label={`${view.label} source data`} tabIndex={0}>
      <table><caption>Sources &amp; chart data · {view.points.length} observations</caption>
        <thead><tr><th scope="col">Study / preparation</th><th scope="col">Date &amp; basis</th><th scope="col">Value &amp; units</th><th scope="col">Source &amp; context</th></tr></thead>
        <tbody>{view.points.map(p => <tr key={p.id} data-source-observation={p.id}>
          <th scope="row">{p.label}<small>{p.preparation}</small></th>
          <td>{pointDate(p)}<small>{p.datePrecision} precision · {p.dateBasis}</small></td>
          <td>{pointValue(p)} {p.unit}</td>
          <td><a href={p.sourceUrl} target="_blank" rel="noreferrer">{p.sourceLabel} ↗</a><p>{p.note}</p><p>{view.id === "historical" ? "Tracker fields" : "Source excerpt"}: “{p.quote}”</p></td>
        </tr>)}</tbody>
      </table>
    </div></ModalTable>
    <ModalSources><ul className="pc-sources">{view.points.map(p => <li key={p.id}><a href={p.sourceUrl} target="_blank" rel="noreferrer">{p.sourceLabel} ↗</a></li>)}</ul></ModalSources>
    {historical.state === "reading" && <ModalData><details className="pc-provenance" data-recording-history>
      <summary>Historical benchmarks · 1957–2014</summary>
      <p>Historical tracker values with year precision and mixed preparations, retained as a separate reference. Experiment dates and unit-quality criteria remain unverified.</p>
      <div className="pc-table-scroll" role="region" aria-label="Historical recording benchmarks" tabIndex={0}>
        <table><caption>Historical provider data · {historical.series!.length} retained checkpoints</caption>
          <thead><tr><th scope="col">Tracker year</th><th scope="col">Reported neurons</th><th scope="col">Preparation / qualification</th></tr></thead>
          <tbody>{historical.series!.map(p => <tr key={String(p.x)} data-historical-year={p.x} data-historical-value={p.y}>
            <th scope="row">{p.x}<small>year precision · inherited tracker date</small></th>
            <td>{p.x === 2014 ? "Approximately " : ""}{number(p.y)}</td>
            <td>{p.x === 2014 ? <>Isolated neonatal mouse retina · ex vivo · approximate tracker estimate. <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC3979611/" target="_blank" rel="noreferrer">Maccione et al. (2014) ↗</a></> : "Preparation and unit-quality criteria remain unverified in this historical tracker."}</td>
          </tr>)}</tbody>
        </table>
      </div>
      <ul>{historical.sources!.map(s => <li key={s.url}><a href={s.url} target="_blank" rel="noreferrer">{s.label} ↗</a></li>)}</ul>
      {historicalProvenance}
    </details></ModalData>}
  </CurveCard>;
}

type Provenance = { providerCommit: string; sha256: string; exportGeneratedAt: string; source: { repository: string } };
export function PerformanceCurves({ data, provenance, selection, flat = false, detail = false }: { detail?: boolean; data: PerformanceData; provenance: Provenance; selection?: readonly string[]; flat?: boolean }) {
  const includes = (id: string) => !selection || selection.includes(id);
  const provenanceDetails = <details className="pc-provenance"><summary>Export &amp; source provenance</summary>
      <p>Archived PL R&amp;D source snapshot.</p>
      <p>Export assembled <time dateTime={provenance.exportGeneratedAt}>{provenance.exportGeneratedAt}</time>.</p>
      <p><a href={`${provenance.source.repository}/tree/${provenance.providerCommit}`} target="_blank" rel="noreferrer">Provider revision {provenance.providerCommit} ↗</a></p>
      <p>Export SHA-256: <code>{provenance.sha256}</code></p>
    </details>;
  const cards = <>
      {includes("simultaneously-recorded-neurons") && <RecordingCard detail={detail} historical={data.record} historicalProvenance={provenanceDetails} />}
      {data.measurements.filter(s => includes(s.id)).map(s => <MeasurementCard key={s.id} detail={detail} series={s} provenance={flat ? provenanceDetails : undefined} />)}
      {!flat && includes("channel-count-frontier") && <article className="pc-card card pc-placeholder" data-coming-soon="channel-count-frontier" aria-labelledby="channel-count-title">
        <span className="pc-eyebrow">Planned capability metric</span>
        <h3 className="pc-card-title" id="channel-count-title">Channel count frontier</h3>
        <p className="pc-coverage">Planned series: maximum simultaneously recorded channels in a human over time. Channels count recording inputs; neuron counts require separate measurements.</p>
        <div className="pc-preview pc-placeholder-preview">
          {/* Decorative placeholder only: no observations, values or inferred frontier. */}
          <svg viewBox="0 0 720 300" aria-hidden="true" focusable="false">
            <path d="M100 28V256H698 M100 85H698 M100 142H698 M100 199H698" fill="none" stroke="var(--border-strong)" strokeWidth="2" />
            <path d="M112 240C240 236 260 206 350 198S490 136 540 120S650 72 684 42" fill="none" stroke="var(--accent)" strokeWidth="5" />
          </svg>
          <span className="pc-coming-soon-label">Coming soon</span>
        </div>
        <p className="pc-chart-note">Source series awaiting compilation. Illustrative preview.</p>
      </article>}
  </>;
  if (flat) return cards;
  return <section className="performance-curves" id={selection ? undefined : "performance_curves"} aria-label="Performance curves">
    {!selection && <><header className="pc-section-header"><div><p className="pc-eyebrow">Neurotech · capability &amp; data supply</p><h2 id="performance-title">Performance curves</h2></div><span className="pc-bounded">Selected sourced checkpoints</span></header>
    <p className="pc-intro">Recording capability, mapped tissue and neural data supply, each with its own units and coverage. Expand a card for definitions, dates and source evidence.</p></>}
    <div className="pc-grid">{cards}</div>
    {provenanceDetails}
  </section>;
}

"use client";

import { useMemo, useSyncExternalStore } from "react";
import type { ChartExplorationSettings } from "@/components/chart-exploration-context";
import type { FieldVelocityGraph } from "@/data/field-velocity-links";
import { chartViewQuery, readDedicatedChartView, readStandaloneChartSettings, updateStandaloneChartUrl, type ChartView } from "@/lib/standalone-chart-state";

const events = ["popstate", "hashchange", "atlas-performance-location"];
function subscribe(callback: () => void) {
  events.forEach(event => window.addEventListener(event, callback));
  return () => events.forEach(event => window.removeEventListener(event, callback));
}
const snapshot = () => window.location.href;
const serverSnapshot = () => "";

export function useStandaloneChartSettings(entry: FieldVelocityGraph) {
  const href = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  const settings = useMemo(() => href ? readStandaloneChartSettings(new URL(href), entry) : {}, [href, entry]);
  const view = href ? readDedicatedChartView(new URL(href), entry) : "chart";
  function update(change: Partial<ChartExplorationSettings>) {
    const current = new URL(window.location.href);
    const next = updateStandaloneChartUrl(current, entry, change);
    if (next.href === current.href) return;
    // Native history integrates with Next without navigation, scroll, or focus changes.
    // Keep router metadata and the overview-return ticket owned by the current entry.
    // A dialog is one history entry: edits replace its view so Close/Back returns
    // to the untouched overview in one step and Forward restores the latest view.
    if (window.history.state?.atlasModalFrom) window.history.replaceState(window.history.state, "", next);
    else window.history.pushState(window.history.state, "", next);
    window.dispatchEvent(new Event("atlas-performance-location"));
  }
  function updateView(view: ChartView) {
    const url = new URL(window.location.href);
    if (readDedicatedChartView(url, entry) === view) return;
    if (view === "data") url.searchParams.set(chartViewQuery, view);
    else url.searchParams.delete(chartViewQuery);
    // Tabs are history entries on dedicated pages; leave the exploration settings,
    // existing query multiplicity, fragment and overview return ticket intact.
    window.history.pushState(window.history.state, "", url);
    window.dispatchEvent(new Event("atlas-performance-location"));
  }
  return { settings, update, view, updateView };
}

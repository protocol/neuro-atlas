import type { ChartExplorationSettings } from "@/components/chart-exploration-context";
import { graphPath, type FieldVelocityGraph } from "@/data/field-velocity-links";
import { readStandaloneChartSettings, standaloneChartParams } from "@/lib/standalone-chart-state";

/** The exploration a commenter was looking at, as the chart's own canonical query string. Default view is null. */
export function commentView(entry: FieldVelocityGraph, settings: ChartExplorationSettings): string | null {
  return standaloneChartParams(entry, settings).toString() || null;
}
/** Parse a stored view through the chart's bounded vocabulary; anything unknown falls back to the default. */
export function settingsFromView(entry: FieldVelocityGraph, view: string | null): ChartExplorationSettings {
  if (!view) return {};
  return readStandaloneChartSettings(new URL(`${graphPath(entry)}?${view}`, "https://atlas.invalid"), entry);
}
/** A full replacement for useStandaloneChartSettings().update: every setting the stored view leaves out is reset. */
export function viewChange(entry: FieldVelocityGraph, view: string | null): Partial<ChartExplorationSettings> {
  return { hidden: undefined, extrapolate: undefined, sensory: undefined, benchmark: undefined, voxels: undefined, growthBaseline: undefined, acquisitionMetric: undefined, ...settingsFromView(entry, view) };
}
export function describeView(entry: FieldVelocityGraph, view: string | null): string {
  const s = settingsFromView(entry, view);
  const parts = [
    s.hidden?.length ? `hid ${s.hidden.join(", ")}` : "",
    s.extrapolate ? "trend fit on" : "", s.sensory ? "sensory overlay on" : "", s.benchmark ? "brain-scale benchmark on" : "",
    s.voxels ? "voxel view" : "", s.growthBaseline === "matched" ? "matched baseline" : "", s.acquisitionMetric === "dollars-per-voxel" ? "dollars per voxel" : "",
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : "default view";
}

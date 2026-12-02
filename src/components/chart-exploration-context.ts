"use client";

import { createContext } from "react";
import type { AcquisitionMetricSelection } from "@/lib/chart-toggle-url";

export type ChartExplorationSettings = {
  hidden?: string[];
  extrapolate?: boolean;
  sensory?: boolean;
  benchmark?: boolean;
  voxels?: boolean;
  growthBaseline?: "science" | "matched";
  acquisitionMetric?: AcquisitionMetricSelection;
};

export type ChartExploration = {
  settings: ChartExplorationSettings;
  update: (settings: Partial<ChartExplorationSettings>) => void;
  supportsBenchmarkExport?: boolean;
  supportsSensoryExport?: boolean;
};
export const ChartExplorationContext = createContext<ChartExploration | null>(null);

export function explorationExportReason(exploration: ChartExploration | null): string | undefined {
  const settings = exploration?.settings;
  if (settings?.hidden?.length || settings?.extrapolate || settings?.voxels
    || (settings?.sensory && !exploration?.supportsSensoryExport)
    || (settings?.benchmark && !exploration?.supportsBenchmarkExport)) return "Chart images are unavailable for this exploration. Use Copy deep link to share this view, or reset the view to export an image.";
  return undefined;
}

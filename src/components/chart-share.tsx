"use client";

import { useCallback, useContext, useLayoutEffect, useRef, useState } from "react";
import { buildChartImage, copyChartImage, downloadChartImage, type ChartExport } from "@/lib/chart-export";
import { ChartExplorationContext, explorationExportReason } from "@/components/chart-exploration-context";
import { GraphExportContext } from "@/components/graph-export-context";
import { registerChart } from "@/lib/chart-export-api";
import { fieldVelocityGraph } from "@/data/field-velocity-links";
import { standaloneChartParams } from "@/lib/standalone-chart-state";
import { DeepInspectorContext } from "@/components/chart-modal-slots";

/** Only explicit clicks snapshot/export. Mounting, hovering and permission failure never write. */
export function ChartShare({ anchor, title, getChart, disabled = false }: {
  anchor: string; title: string; getChart: () => ChartExport; disabled?: boolean;
}) {
  const exploration = useContext(ChartExplorationContext);
  const unavailable = explorationExportReason(exploration);
  const entry = fieldVelocityGraph(anchor);
  const chartState = exploration && entry ? standaloneChartParams(entry, exploration.settings).toString() : "";
  const captureChart = useCallback(() => ({ ...getChart(), chartState }), [getChart, chartState]);
  const exportRequest = useContext(GraphExportContext);
  const chartVisible = useContext(DeepInspectorContext)?.chartVisible !== false;
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  // Expose this chart's exact export (same svg/notes/legend) on window.neuroAtlas while mounted.
  useLayoutEffect(() => {
    if (!chartVisible || disabled || unavailable) return;
    return registerChart(anchor, { title, getChart: captureChart }, exportRequest?.id);
  }, [anchor, title, captureChart, chartVisible, disabled, exportRequest, unavailable]);
  async function run(download: boolean) {
    if (!chartVisible || pending.current) return;
    pending.current = true; setBusy(true); setStatus(download ? "Preparing PNG…" : "Preparing chart…");
    try {
      const image = buildChartImage(captureChart(), window.location.href);
      if (download) { await downloadChartImage(image); setStatus("PNG downloaded."); }
      else { await copyChartImage(image); setStatus("PNG copied."); }
    } catch {
      setStatus(download ? "PNG download failed. Try again, or use Copy deep link." : "Chart copy failed. Use Download PNG and Copy deep link.");
    } finally { pending.current = false; setBusy(false); }
  }
  if (unavailable) return <p className="exploration-export-note" data-exploration-export-disabled>{unavailable}</p>;
  return <div className="pc-share" data-chart-share>
    <button type="button" data-copy-chart={anchor} aria-label={`Copy chart: ${title}`} disabled={busy || disabled} onClick={() => void run(false)}>Copy chart</button>
    <button type="button" data-download-chart={anchor} aria-label={`Download PNG: ${title}`} disabled={busy || disabled} onClick={() => void run(true)}>Download PNG</button>
    <span role="status" aria-live="polite">{status}</span>
  </div>;
}

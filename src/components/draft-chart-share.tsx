"use client";

import { useContext, useState } from "react";
import { GraphPreviewSourceContext } from "@/components/field-velocity-route-context";

import { chartCopiedUrl } from "@/lib/chart-export";
import { canonicalMetricAnchor } from "@/data/draft-chart-links";


export function DraftChartShare({ anchor: legacyAnchor, label, className = "draft-chart-share" }: { anchor: string; label: string; card?: boolean; className?: string }) {
  const anchor = canonicalMetricAnchor(legacyAnchor);
  const previewSource = useContext(GraphPreviewSourceContext);
  const urlFor = (current: string, target: string) => chartCopiedUrl(previewSource?.(current) ?? current, target);
  // Clipboard feedback belongs to the exact URL that was attempted. A view
  // change must not relabel an old fallback or a late clipboard result.
  const [result, setResult] = useState({ url: "", status: "", fallback: "" });
  const isCurrent = !!result.url && typeof window !== "undefined" && result.url === urlFor(window.location.href, anchor);
  const { status, fallback } = isCurrent ? result : { status: "", fallback: "" };
  return <div className={className}>
    <button type="button" data-copy-draft-link={anchor} aria-label={`Copy deep link to ${label}`} onClick={async () => {
      const url = urlFor(window.location.href, anchor);
      try {
        await navigator.clipboard.writeText(url);
        setResult({ url, fallback: "", status: "Deep link copied" });
      } catch {
        setResult({ url, fallback: url, status: "Copy failed. Select and copy the deep link below." });
      }
    }}>Copy deep link</button>
    <span role="status">{status}</span>
    {fallback && <div className="chart-link-fallback">
      <input readOnly value={fallback} aria-label={`Deep link for ${label}`} onFocus={event => event.currentTarget.select()} />
      <a href={fallback}>Open deep page</a>
    </div>}
  </div>;
}

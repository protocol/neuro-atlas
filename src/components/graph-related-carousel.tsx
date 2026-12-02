"use client";

import { useContext } from "react";
import { FieldVelocityRouteContext, GraphPreviewSourceContext } from "@/components/field-velocity-route-context";
import { atlasPath } from "@/lib/atlas-path";
import { recordingViewQuery } from "@/lib/recording-view";
import { DraftChartsSection } from "@/components/sections/draft-charts-section";
import { PaceReadings } from "@/components/pace-readings";
import { LatencyEvidenceCard } from "@/components/latency-evidence-card";
import { ParticipantCommitments } from "@/components/participant-commitments";
import { PerformanceCurves } from "@/components/performance-curves";
import { PublicationCharts } from "@/components/publication-charts";
import { GoogleTrends } from "@/components/google-trends";
import { useMetricCardHeight } from "@/components/use-metric-card-height";
import { revealFocusedTile } from "@/components/metric-rail-focus";
import { FIELD_VELOCITY_GRAPHS, graphPath, type FieldVelocityGraph } from "@/data/field-velocity-links";
import SNAPSHOT from "@/data/field-velocity/neurotech.snapshot.json";
import PROVENANCE from "@/data/field-velocity/neurotech.snapshot.json.provenance.json";
import PUBLICATIONS from "@/data/publications/publication-charts.snapshot.json";
import { parseFeed } from "@/lib/field-velocity/schema";
import { selectPace, selectPerformance } from "@/lib/field-velocity/performance";

const feed = parseFeed(SNAPSHOT);
const pace = selectPace(feed);
const performance = selectPerformance(feed);

function peerActionSource(current: string) {
  const source = new URL(current);
  source.searchParams.delete(recordingViewQuery);
  return source.href;
}

function RelatedPreview({ entry }: { entry: FieldVelocityGraph }) {
  switch (entry.graph.renderer) {
    case "draft": case "timeline": return <DraftChartsSection flat showGaps={false} selection={[entry.target]} />;
    case "citation": return <PaceReadings data={pace} flat selection={[entry.target]} />;
    case "latency": return <LatencyEvidenceCard />;
    case "participants": return <ParticipantCommitments />;
    case "recording": return <PerformanceCurves data={performance} provenance={PROVENANCE} flat selection={[entry.target]} />;
    case "publication": return <PublicationCharts snapshot={PUBLICATIONS} selection={[entry.target]} />;
    case "trends": return <GoogleTrends flat selection={["neurotech"]} />;
  }
}

/** Reuse the catalog's real preview cards, mounting only this page's registry peers. */
export function GraphRelatedCarousel({ entry }: { entry: FieldVelocityGraph }) {
  const ref = useMetricCardHeight();
  const current = useContext(FieldVelocityRouteContext);
  // SSR has no browser location. Only the path matters; this reserved origin is never emitted.
  const route = new URL(current || `https://atlas.invalid${atlasPath(graphPath(entry))}`);
  // Every destination is a different chart, so a recording view never transfers to a peer.
  route.searchParams.delete(recordingViewQuery);
  const peers = FIELD_VELOCITY_GRAPHS.filter(peer => peer.graph.group === entry.graph.group && peer.slug !== entry.slug);
  return <GraphPreviewSourceContext.Provider value={peerActionSource}><FieldVelocityRouteContext.Provider value={route.href}><nav ref={ref} className="graph-related metrics-index" aria-label="More in this group">
    <h2>More in this group</h2>
    <div className="metric-category-content">
      <div className="metric-chart-rail" data-metric-rail role="region" aria-label="Related charts" tabIndex={0} onFocusCapture={revealFocusedTile}>
        {peers.map(peer => <RelatedPreview key={peer.slug} entry={peer} />)}
      </div>
    </div>
  </nav></FieldVelocityRouteContext.Provider></GraphPreviewSourceContext.Provider>;
}

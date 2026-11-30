/** Visual sizes, not data encodings. Overlap rings are multiples of the base radius. */
export const CHART_PRESENTATION = {
  // Screen-space type roles; family CSS is regression-checked against these.
  previewTitleFontSize: 16,
  modalTitleFontSize: 18,
  labelFontSize: 12,
  supportingFontSize: 12,
  previewRadius: 5,
  expandedRadius: 6,
  denseLineRadius: 2.5,
  focusRadius: 7,
  markerStrokeWidth: 1.5,
} as const;

/** Default categories only. Source-assigned and scientific semantic palettes take precedence. */
export const CHART_CATEGORICAL_PALETTE = [
  "var(--accent)", "#238e91", "#cd732f", "#9275ca", "#cb6285", "#647d3d", "#447dc4",
] as const;

/** Screen-space roles, never quantitative widths, text halos or interaction targets.
 * Explicit export widths keep the same intent independently of the source viewport. */
export const CHART_STROKES = {
  series: { strokeWidth: 2, vectorEffect: "non-scaling-stroke", "data-export-stroke-width": 2 },
  fit: { strokeWidth: 2, vectorEffect: "non-scaling-stroke", "data-export-stroke-width": 2 },
  interval: { strokeWidth: 2, vectorEffect: "non-scaling-stroke", "data-export-stroke-width": 2 },
  referenceTick: { strokeWidth: 2, vectorEffect: "non-scaling-stroke", "data-export-stroke-width": 2 },
  separator: { strokeWidth: .75, vectorEffect: "non-scaling-stroke", "data-export-stroke-width": .75 },
  reference: { strokeWidth: 1, vectorEffect: "non-scaling-stroke", "data-export-stroke-width": 1 },
  grid: { strokeWidth: 1, vectorEffect: "non-scaling-stroke", "data-export-stroke-width": 1 },
} as const;

// Exact renderer-only identities whose ordinal differs across related views.
// Keep the reviewed neuron-count scope colors; never infer species from prose.
const flyScopeColors = {
  "Whole adult fly": "#238e91", "Partial adult fly": "#cd732f", "Whole larval fly": "#9275ca",
} as const;
export const CHART_CATEGORY_COLORS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  "largest-connectome-neurons": flyScopeColors,
  "largest-connectome-synapses": flyScopeColors,
  "neuralink-cumulative": { Neuralink: CHART_CATEGORICAL_PALETTE[1] },
};
export const CHART_TRACK_COLORS: Readonly<Record<string, string>> = {
  "neuralink-cumulative": CHART_CATEGORICAL_PALETTE[1],
};

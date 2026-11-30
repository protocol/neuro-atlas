import { chartShareAttribution } from "@/lib/chart-share-attribution";
import { atlasBasePath } from "@/lib/atlas-path";
import { fieldVelocityLink, graphPath, type FieldVelocityGraph } from "@/data/field-velocity-links";
import { recordingViewQuery, recordingViewToken, type RecordingViewId } from "@/lib/recording-view";
import { readStandaloneChartSettings, standaloneChartParams, standaloneChartStateKeys } from "@/lib/standalone-chart-state";
import { acquisitionMetricQuery, type AcquisitionMetricSelection } from "@/lib/chart-toggle-url";
import { neuronReferenceQuery, neuronReferenceTarget, neuronReferencesFromUrl, neuronReferenceToken } from "@/lib/neuron-reference-url";
import { EXPORT_BLUE, PL_RESEARCH_LOGO } from "@/lib/chart-export-brand";
import { CHART_STROKES } from "./chart-presentation";

export type ChartLegendEntry = { label: string; color: string; marker?: "circle" | "square" | "triangle" | "diamond" | "line" | "dashed" };
type PointKeyBar = { fraction: number; lowerBound: boolean };
export type ChartPointKeyEntry = ChartLegendEntry & {
  pointId?: string;
  /** The number already painted next to this observation at the source layout width. */
  badge?: number;
  details?: string[];
  bars?: readonly [PointKeyBar | null, PointKeyBar | null];
  barLabels?: readonly [string, string];
};
export type ChartExport = { svg: SVGSVGElement; title: string; anchor: string; notes: string[]; chartState?: string; acquisitionMetric?: AcquisitionMetricSelection; neuronReferences?: string; recordingView?: RecordingViewId; captionNotes?: string[]; datasetCredit?: string; legend?: ChartLegendEntry[]; pointKey?: ChartPointKeyEntry[]; pointKeyNote?: string; pointKeyScaleNote?: string };
export type ChartImage = { svg: string; width: number; height: number; url: string; title: string; filename: string };
const NS = "http://www.w3.org/2000/svg";
const tags = new Set(["svg", "g", "path", "line", "polyline", "polygon", "rect", "circle", "ellipse", "text", "tspan", "title", "desc"]);
const attributes = new Set(["viewBox", "preserveAspectRatio", "x", "y", "x1", "x2", "y1", "y2", "cx", "cy", "r", "rx", "ry", "width", "height", "d", "points", "dx", "dy", "transform", "textLength", "lengthAdjust"]);
const styles = ["fill", "fill-opacity", "fill-rule", "stroke", "stroke-width", "stroke-opacity", "stroke-dasharray", "stroke-dashoffset", "stroke-linecap", "stroke-linejoin", "opacity", "font-size", "font-weight", "font-style", "text-anchor", "dominant-baseline", "paint-order", "letter-spacing"];
const escape = (text: string) => text.replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
const INK = "#172033";
// SVG-image decoding cannot rely on the page's loaded webfont. These system
// faces are metric-compatible; Linux rasterizers resolve Arial to Liberation Sans.
const EXPORT_FONT = "Arial, Helvetica, Liberation Sans, sans-serif";

function colorKey(value: string) {
  const color = value.trim().toLowerCase();
  if (color === "white") return "#ffffff";
  if (color === "black") return "#000000";
  if (/^#[\da-f]{3}$/.test(color)) return `#${[...color.slice(1)].map(c => c + c).join("")}`;
  const rgb = color.match(/^rgb\(\s*(\d+)[, ]+\s*(\d+)[, ]+\s*(\d+)\s*\)$/);
  return rgb ? `#${rgb.slice(1).map(c => Number(c).toString(16).padStart(2, "0")).join("")}` : color;
}

/** Match the actual resolved theme, not a presumed dark-mode hex palette.
 * Only neutral theme paints change; quantitative series colors remain intact. */
function exportPalette(source: Element) {
  const palette = new Map<string, string>();
  for (const [token, paint] of Object.entries({ surface: "#ffffff", "surface-raised": "#ffffff", background: "#ffffff", foreground: INK, muted: "#616b7c", faint: "#677184", border: "#dfe5ec", "border-strong": "#c3ccda" })) {
    const value = resolved(`var(--${token})`, source);
    if (value) palette.set(colorKey(value), paint);
  }
  return palette;
}

function exportPaint(value: string, source: Element, palette: Map<string, string>, text = false) {
  const paint = resolved(value, source), key = colorKey(paint);
  const themed = palette.get(key);
  if (themed) return text && themed === "#ffffff" ? INK : themed;
  // Explicit/inherited white or black labels also need dark ink on white.
  if (text && /^#[\da-f]{6}$/.test(key)) {
    const rgb = [1, 3, 5].map(i => parseInt(key.slice(i, i + 2), 16));
    if (Math.max(...rgb) - Math.min(...rgb) < 12) return INK;
  }
  return paint;
}

/** Share stable chart identity and bounded chart-scoped settings, never userinfo
 * or arbitrary query tokens. App navigation retains its separate query contract. */
function mountedBase(url: URL) {
  // Accept the app’s current validated mount, including the public proxy prefix.
  const path = url.pathname.match(/^((?:\/[a-z0-9_-]+)*)\/field-velocity(?:\/[a-z0-9-]+)?\/?$/i);
  return path?.[1] ?? atlasBasePath;
}

export function chartShareUrl(current: string, anchor: string) {
  const link = fieldVelocityLink(anchor);
  if (!link) throw new Error("Unknown chart link");
  const url = new URL(current);
  if (!/^https?:$/.test(url.protocol)) throw new Error("Chart links require HTTP(S)");
  const recordingView = link.graph?.renderer === "recording" ? recordingViewToken(url) : undefined;
  const settings = link.graph ? standaloneChartParams(link as FieldVelocityGraph, readStandaloneChartSettings(url, link as FieldVelocityGraph)) : new URLSearchParams();
  const neuronRefs = neuronReferenceToken(neuronReferencesFromUrl(url, anchor));
  const base = mountedBase(url);
  url.pathname = base + (link.graph ? graphPath(link as FieldVelocityGraph) : "/field-velocity");
  url.hash = link.graph ? "" : link.slug;
  url.username = ""; url.password = ""; url.search = "";
  if (recordingView) url.searchParams.set(recordingViewQuery, recordingView);
  settings.forEach((value, key) => url.searchParams.set(key, value));
  if (neuronRefs) url.searchParams.set(neuronReferenceQuery, neuronRefs);
  return url.href;
}

/** Deliberate sharing only: canonical/export URLs never carry campaign tags. */
export function chartCopiedUrl(current: string, anchor: string) {
  const url = new URL(chartShareUrl(current, anchor));
  const link = fieldVelocityLink(anchor);
  if (link?.graph) chartShareAttribution(link.slug).forEach((value, key) => url.searchParams.set(key, value));
  return url.href;
}

export function chartImageFilename(anchor: string, currentUrl: string) {
  const link = fieldVelocityLink(anchor);
  if (link?.kind !== "chart") throw new Error("Unknown chart filename");
  const view = link.graph?.renderer === "recording" ? recordingViewToken(new URL(currentUrl)) : undefined;
  return `neuro-atlas-${link.slug}${view ? `-${view}` : ""}.png`;
}

function resolved(value: string, source: Element): string {
  const view = source.ownerDocument.defaultView!;
  let output = value;
  for (let depth = 0; depth < 5 && output.includes("var("); depth++) {
    output = output.replace(/var\((--[\w-]+)(?:,\s*([^()]+))?\)/g, (_, name, fallback) => {
      let node: Element | null = source;
      while (node) {
        const token = view.getComputedStyle(node).getPropertyValue(name).trim();
        if (token) return token;
        node = node.parentElement;
      }
      return fallback ?? "";
    });
  }
  if (output === "currentColor") output = view.getComputedStyle(source).color;
  // No CSS resource loads, active markup, or unresolved custom properties.
  return /url\s*\(|var\s*\(|[<>]/i.test(output) ? "" : output;
}

/** Geometry-only allowlist: no HTML, links, images, stylesheets, scripts or resources. */
function safePlot(source: Element, palette: Map<string, string>): Element | null {
  if (!tags.has(source.localName) || source.getAttribute("role") === "tooltip" || source.hasAttribute("data-export-exclude")) return null;
  const doc = source.ownerDocument;
  const result = doc.createElementNS(NS, source.localName);
  for (const attr of source.attributes) {
    if (attributes.has(attr.name) || /^data-(source-observation|curve-point|value|trend-point|date|term|target-line|extrapolation-line|confidence|under-indexed|annotation-key|annotation-leader)$/.test(attr.name)) result.setAttribute(attr.name, attr.value);
  }
  const computed = doc.defaultView!.getComputedStyle(source);
  for (const name of styles) {
    // Explicit mark paint is the data/style contract, not pointer-only CSS emphasis.
    const raw = (source as SVGElement).style.getPropertyValue(name) || source.getAttribute(name) || computed.getPropertyValue(name) || "";
    const value = name === "fill" || name === "stroke" ? exportPaint(raw, source, palette, name === "fill" && ["text", "tspan"].includes(source.localName)) : resolved(raw, source);
    if (value) result.setAttribute(name, value);
  }
  if (source.localName === "rect" && source.parentElement?.localName === "svg" && !source.hasAttribute("data-value") && result.getAttribute("fill") !== "none") {
    const frame = (source.parentElement.getAttribute("viewBox") ?? "").split(/[ ,]+/).map(Number);
    const extent = (name: string, dimension: number) => source.getAttribute(name) === "100%" ? dimension : Number(source.getAttribute(name) ?? 0);
    if (frame.length === 4 && Number(source.getAttribute("x") ?? 0) <= frame[0] && Number(source.getAttribute("y") ?? 0) <= frame[1] && extent("width", frame[2]) >= frame[2] && extent("height", frame[3]) >= frame[3]) result.setAttribute("fill", "#ffffff");
  }
  for (const name of ["r", "stroke-width"]) {
    const value = source.getAttribute(`data-export-${name}`);
    if (value && /^\d+(\.\d+)?$/.test(value)) result.setAttribute(name, value);
  }
  // Screen-space UI labels use canonical coordinate-size type in the full-width
  // export, independent of the browser viewport/height cap that produced it.
  if (source.getAttribute("vector-effect") === "non-scaling-stroke") result.setAttribute("vector-effect", "non-scaling-stroke");
  const explicitFont = source.getAttribute("data-export-font-size");
  const exportFont = Number(explicitFont ?? source.closest("svg[data-export-font-size]")?.getAttribute("data-export-font-size") ?? 12);
  const validFont = Number.isFinite(exportFont) && exportFont >= 8 && exportFont <= 24;
  result.setAttribute("font-size", String(validFont ? exportFont : 12));
  // A per-label role preserves count/label hierarchy in canonical chart units.
  if (explicitFont !== null && validFont && ["text", "tspan"].includes(source.localName)) result.setAttribute("data-export-font-size", String(exportFont));
  // Use a portable font, not an unavailable external webfont in an SVG image.
  if (["text", "tspan"].includes(source.localName)) result.setAttribute("font-family", EXPORT_FONT);
  if (source.localName === "text") {
    const root = source.parentElement;
    const frame = (root?.getAttribute("viewBox") ?? "").split(/[ ,]+/).map(Number);
    const labelY = Number(source.getAttribute("y") ?? 0);
    // Explicit family captions, plus the fixed-viewBox Curve unit/date captions.
    // Numeric ticks and observation/target labels keep their quantitative anchors.
    if (source.classList.contains("draft-plot-axis-title") || (root?.localName === "svg" && frame.length === 4 && /[a-z]/i.test(source.textContent ?? "") && (labelY <= frame[1] + 24 || labelY >= frame[1] + frame[3] - 12))) result.setAttribute("data-export-axis-caption", "true");
  }
  for (const child of source.childNodes) {
    if (child.nodeType === 3) result.append(doc.createTextNode(child.textContent ?? ""));
    else if (child.nodeType === 1) { const clean = safePlot(child as Element, palette); if (clean) result.append(clean); }
  }
  return result;
}

/** Measure only the inert, canonical-font clone in a CSS-isolated hidden tree.
 * getBBox includes actual glyphs (anchors, tspans and transforms), not viewport
 * clipping or source CSS. No source element is resized, recolored or moved. */
function plotBounds(plot: Element) {
  if (typeof (plot as SVGGraphicsElement).getBBox !== "function") return null;
  const host = plot.ownerDocument.createElement("div");
  host.style.cssText = "position:fixed;left:0;top:0;visibility:hidden;pointer-events:none;contain:strict;width:0;height:0";
  host.attachShadow({ mode: "closed" }).append(plot);
  try {
    plot.ownerDocument.body.append(host);
    const box = (plot as SVGGraphicsElement).getBBox();
    return [box.x, box.y, box.width, box.height].every(Number.isFinite) && box.width > 0 ? box : null;
  } catch { return null; }
  finally { plot.remove(); host.remove(); }
}

function safeFrame(plot: Element, original: number[]) {
  const [x, y, width, height] = original;
  const captions = [...plot.querySelectorAll('[data-export-axis-caption]')];
  for (const caption of captions) caption.setAttribute("display", "none");
  const bounds = plotBounds(plot);
  let left = x, top = y, right = x + width, bottom = y + height;
  if (bounds) {
    left = Math.min(left, bounds.x - 4); top = Math.min(top, bounds.y - 4);
    right = Math.max(right, bounds.x + bounds.width + 4); bottom = Math.max(bottom, bounds.y + bounds.height + 4);
  } else {
    // DOM-only tests/older SVG engines: conservative em envelopes, never a tiny
    // getBoundingClientRect viewport. Native rasterizers use actual glyph bounds.
    for (const label of plot.querySelectorAll("text, tspan")) {
      if (label.closest('[data-export-axis-caption]')) continue;
      const parent = label.parentElement!;
      const px = Number(label.getAttribute("x") ?? parent.getAttribute("x") ?? 0);
      const py = Number(label.getAttribute("y") ?? parent.getAttribute("y") ?? 0);
      const size = Number(label.getAttribute("font-size"));
      const length = [...(label.textContent ?? "")].length * size;
      const anchor = label.getAttribute("text-anchor") ?? parent.getAttribute("text-anchor");
      const start = px - (anchor === "end" ? length : anchor === "middle" ? length / 2 : 0);
      left = Math.min(left, start - 4); right = Math.max(right, start + length + 4);
      top = Math.min(top, py - size - 4); bottom = Math.max(bottom, py + size * .3 + 4);
    }
  }
  for (const caption of captions) {
    caption.removeAttribute("display");
    for (const label of [caption, ...caption.querySelectorAll("tspan")]) {
      label.setAttribute("x", String(left)); label.setAttribute("text-anchor", "start");
    }
  }
  return [left, top, right - left, bottom - top];
}

function wrap(text: string, columns: number) {
  const lines: string[] = [];
  let line = "";
  for (const word of text.replace(/\s+/g, " ").trim().split(" ")) {
    // Also bound long links/unbroken source names, without losing any characters.
    const chunks = word.match(new RegExp(`.{1,${columns}}`, "gu")) ?? [""];
    for (const chunk of chunks) {
      if (line && line.length + chunk.length + 1 > columns) { lines.push(line); line = ""; }
      line += `${line ? " " : ""}${chunk}`;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** Snapshot synchronously on the click: never screenshot a clipped viewport or UI. */
export function buildChartImage(chart: ChartExport, currentUrl: string): ChartImage {
  const { svg: source, title, anchor, recordingView } = chart;
  const box = (source.getAttribute("viewBox") ?? "").trim().split(/[ ,]+/).map(Number);
  if (box.length !== 4 || !box.every(Number.isFinite) || box[2] <= 0 || box[3] <= 0) throw new Error("Chart has no usable viewBox");
  const url = chartShareUrl(currentUrl, anchor);
  const entry = fieldVelocityLink(anchor);
  const settings = entry?.graph ? readStandaloneChartSettings(new URL(currentUrl), entry as FieldVelocityGraph) : {};
  const expectedState = entry?.graph ? standaloneChartParams(entry as FieldVelocityGraph, settings).toString() : "";
  const stateRoot = source.closest("[data-chart-state]");
  const renderedState = stateRoot?.getAttribute("data-chart-state") ?? "";
  // Existing component-only popouts still own #138's legacy switch contract.
  // They may emit a migrated link, but cannot claim typed state they never render.
  const legacyComponent = !stateRoot && !chart.chartState
    && !standaloneChartStateKeys.some(key => (key !== acquisitionMetricQuery || chart.acquisitionMetric === undefined) && new URL(currentUrl).searchParams.has(key));
  if (!legacyComponent && ((chart.chartState ?? "") !== expectedState || renderedState !== (chart.chartState ?? ""))) {
    throw new Error("Chart state changed or is not ready. Retry export.");
  }
  // Legacy quantity controls also export canonical links. Bind their captured
  // metric to both the actual SVG owner and the validated source-scoped URL.
  if (chart.acquisitionMetric !== undefined && (
    chart.acquisitionMetric !== (settings.acquisitionMetric ?? "voxels-per-dollar") ||
    source.closest("[data-acquisition-metric-state]")?.getAttribute("data-acquisition-metric-state") !== chart.acquisitionMetric
  )) throw new Error("Acquisition state changed or is not ready. Retry export.");
  if (entry?.target === neuronReferenceTarget) {
    const expectedReferences = neuronReferencesFromUrl(new URL(currentUrl), anchor);
    const renderedReferences = source.closest("[data-neuron-reference-state]")?.getAttribute("data-neuron-reference-state") ?? undefined;
    // A queued URL, registration and live SVG owner must describe one view.
    // Legacy default-only SVGs cannot claim an enabled reference selection.
    if ((chart.neuronReferences !== undefined || renderedReferences !== undefined || expectedReferences !== "none")
      && (chart.neuronReferences !== expectedReferences || renderedReferences !== chart.neuronReferences)) {
      throw new Error("Neuron reference state changed or is not ready. Retry export.");
    }
  }
  // A registration can lag the committed SVG, and a queued URL can lag both.
  // Validate all three in the same synchronous step that serializes the plot.
  if (recordingView !== undefined && (
    source.closest("[data-recording-view]")?.getAttribute("data-recording-view") !== recordingView ||
    (recordingViewToken(new URL(url)) ?? "historical") !== recordingView
  )) throw new Error("Recording view changed or is not ready. Retry export.");
  const width = 1200, inset = 48, plotWidth = width - inset * 2;
  const background = "#ffffff", ink = INK;
  const palette = exportPalette(source);
  const body: string[] = [`<rect data-export-signature="blue" x="48" y="0" width="84" height="9" fill="${EXPORT_BLUE}"/>`];
  let cursor = 40;
  const text = (content: string, size = 18, bold = false, left = inset, paint = ink) => {
    for (const line of wrap(content, Math.floor((width - inset - left) / (size * .62)))) {
      cursor += size * 1.45;
      body.push(`<text x="${left}" y="${cursor}" fill="${escape(paint)}" font-family="${EXPORT_FONT}" font-size="${size}"${bold ? ' font-weight="700"' : ""}>${escape(line)}</text>`);
    }
  };
  text(title, 30, true);
  cursor += 24;
  const clone = safePlot(source, palette)!;
  let frame = box;
  // Adaptive source frames can be phone- or desktop-wide. Keep canonical 12
  // coordinate units where practical, bounded to 16–22 image pixels, then refit
  // the internal glyph gutter. Only presentation type changes, never mark data.
  for (let pass = 0; pass < 3; pass++) {
    const scale = plotWidth / frame[2];
    for (const label of clone.querySelectorAll("text, tspan")) {
      if (label.hasAttribute("data-export-font-size")) continue;
      const size = Number(label.getAttribute("font-size"));
      label.setAttribute("font-size", String(Math.max(16 / scale, Math.min(22 / scale, size))));
    }
    frame = safeFrame(clone, box);
  }
  const plotHeight = frame[3] * plotWidth / frame[2];
  clone.setAttribute("x", String(inset)); clone.setAttribute("y", String(cursor));
  clone.setAttribute("width", String(plotWidth)); clone.setAttribute("height", String(plotHeight));
  clone.setAttribute("viewBox", frame.join(" "));
  body.push(new source.ownerDocument.defaultView!.XMLSerializer().serializeToString(clone));
  cursor += plotHeight + 12;
  const legendMarker = (entry: ChartLegendEntry, left: number, cy: number) => {
    const color = escape(exportPaint(entry.color, source, palette) || ink);
    return entry.marker === "line" || entry.marker === "dashed"
      ? `<line x1="${left}" x2="${left + 22}" y1="${cy}" y2="${cy}" stroke="${color}" stroke-width="${CHART_STROKES.series.strokeWidth}"${entry.marker === "dashed" ? ' stroke-dasharray="7 3"' : ""}/>`
      : entry.marker === "square" ? `<rect x="${left + 2}" y="${cy - 6}" width="12" height="12" fill="${color}"/>`
      : entry.marker === "triangle" ? `<polygon points="${left + 8},${cy - 7} ${left + 15},${cy + 6} ${left + 1},${cy + 6}" fill="${color}"/>`
      : entry.marker === "diamond" ? `<polygon points="${left + 8},${cy - 7} ${left + 15},${cy} ${left + 8},${cy + 7} ${left + 1},${cy}" fill="${color}"/>`
      : `<circle cx="${left + 8}" cy="${cy}" r="6" fill="${color}"/>`;
  };
  for (const entry of chart.legend ?? []) {
    body.push(legendMarker(entry, inset, cursor + 21)); text(entry.label, 18, false, 82);
  }
  if (chart.datasetCredit) {
    body.push('<g data-export-dataset-credit="true">');
    text(chart.datasetCredit, 16);
    body.push('</g>');
    cursor += 8;
  }
  cursor += 20;
  const footerY = cursor + 20;
  const footerLink = wrap(url, 85);
  const footerHeight = Math.max(54, 26 + footerLink.length * 22);
  body.push(`<g data-export-footer="true"><line x1="${inset}" x2="${width - inset}" y1="${cursor}" y2="${cursor}" stroke="#dfe5ec" stroke-width="1"/><svg data-export-brand="pl-rd" x="${inset}" y="${footerY}" width="124" height="54" viewBox="0 0 406 176">${PL_RESEARCH_LOGO}</svg><text x="${width - inset}" y="${footerY + 19}" text-anchor="end" fill="${ink}" font-family="${EXPORT_FONT}" font-size="20" font-weight="700" data-export-info="true">More information on Neuro Atlas.</text>${footerLink.map((line, i) => `<text x="${width - inset}" y="${footerY + 44 + i * 22}" text-anchor="end" fill="#52647d" font-family="${EXPORT_FONT}" font-size="16">${escape(line)}</text>`).join("")}</g>`);
  cursor = footerY + footerHeight;
  // Complete the branded chart before the concise study-identification key.
  // Methods and task notes remain on site; the optional key is safe to crop off.
  const cropBottom = Math.ceil(cursor + 16);
  if (chart.pointKey?.length) {
    cursor = cropBottom + 18;
    body.push('<g data-export-point-key="true">');
    text(chart.pointKeyNote ?? "Study key", 16, true);
    if (chart.pointKeyScaleNote) text(chart.pointKeyScaleNote, 16);
    cursor += 8;
    const size = 16, gap = 32, columnWidth = (plotWidth - gap) / 2, textInset = 26;
    const columns = Math.floor((columnWidth - textInset) / (size * .62));
    for (let index = 0; index < chart.pointKey.length; index += 2) {
      const entries = chart.pointKey.slice(index, index + 2).map(entry => ({
        entry, lines: wrap(entry.label, columns), details: entry.details?.flatMap(detail => wrap(detail, columns)) ?? [],
      }));
      const rowHeights = entries.map(({ entry, lines, details }, column) => {
        const left = inset + column * (columnWidth + gap), textLeft = left + textInset;
        const pointId = entry.pointId ? ` data-export-point-id="${escape(entry.pointId)}"` : "";
        body.push(`<g data-export-point-key-entry="${index + column + 1}"${pointId}>`);
        const cy = cursor + size * 1.1;
        if (entry.badge !== undefined && Number.isSafeInteger(entry.badge) && entry.badge > 0) {
          const color = escape(exportPaint(entry.color, source, palette) || ink);
          body.push(`<g data-export-point-key-badge="true"><rect x="${left}" y="${cy - 9}" width="19" height="18" rx="4" fill="${background}" stroke="${color}"/><text x="${left + 9.5}" y="${cy + 4.5}" text-anchor="middle" fill="${ink}" font-family="${EXPORT_FONT}" font-size="14" font-weight="700">${entry.badge}</text></g>`);
        } else body.push(legendMarker(entry, left, cy));
        const rowStep = size * 1.45;
        lines.forEach((line, row) => body.push(`<text x="${textLeft}" y="${cursor + (row + 1) * rowStep}" fill="${ink}" font-family="${EXPORT_FONT}" font-size="${size}">${escape(line)}</text>`));
        let offset = lines.length * size * 1.45;
        if (entry.bars) {
          const trackWidth = (columnWidth - textInset - 28) / 2;
          const captionHeight = entry.barLabels ? rowStep : 0;
          const barY = cursor + offset + captionHeight + 8;
          entry.bars.forEach((bar, lane) => {
            const barX = textLeft + lane * (trackWidth + 20);
            const paint = lane === 0 ? EXPORT_BLUE : "#52647d";
            body.push(`<g data-export-point-key-bar="${lane + 1}">`);
            if (entry.barLabels) body.push(`<text data-export-bar-label="true" x="${barX}" y="${barY - 8}" fill="#52647d" font-family="${EXPORT_FONT}" font-size="${size}">${escape(entry.barLabels[lane])}</text>`);
            if (bar && Number.isFinite(bar.fraction) && bar.fraction > 0 && bar.fraction <= 1) {
              const fill = bar.fraction * trackWidth;
              body.push(`<rect data-export-bar-track="true" x="${barX}" y="${barY}" width="${trackWidth}" height="5" fill="#dfe5ec"/>`);
              body.push(`<rect data-export-bar-fill="true" x="${barX}" y="${barY}" width="${fill}" height="5" fill="${paint}"/>`);
              if (bar.lowerBound) {
                const end = barX + fill;
                body.push(`<path data-export-bar-lower-bound="true" d="M${end},${barY - 3} l5,5.5 -5,5.5" fill="none" stroke="${paint}" stroke-width="2"/>`);
              }
            }
            body.push('</g>');
          });
          offset += 14 + captionHeight;
        }
        for (const line of details) {
          offset += rowStep;
          body.push(`<text data-export-point-key-detail="true" x="${textLeft}" y="${cursor + offset}" fill="#52647d" font-family="${EXPORT_FONT}" font-size="${size}">${escape(line)}</text>`);
        }
        body.push('</g>');
        return offset;
      });
      cursor += Math.max(...rowHeights) + 8;
    }
    body.push('</g>');
  }
  const height = Math.ceil(cursor + 40);
  const evidence = `<desc>${escape(chart.notes.join("\n"))}</desc>`;
  // Fail explicitly rather than silently clipping scientific scope or overflowing a canvas.
  if (height > 6000 || body.join("").length + evidence.length > 4_000_000) throw new Error("Chart export exceeds safe image bounds");
  return { svg: `<svg xmlns="${NS}" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"${chart.pointKey?.length ? ` data-export-crop-bottom="${cropBottom}"` : ""}>${evidence}<rect width="100%" height="100%" fill="${escape(background)}"/>${body.join("")}</svg>`, width, height, url, title, filename: chartImageFilename(anchor, url) };
}

export async function chartPng(image: ChartImage): Promise<Blob> {
  const blob = new Blob([image.svg], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => { img.onload = () => resolve(); img.onerror = () => reject(new Error("Chart image could not be rendered")); img.src = url; });
    const canvas = document.createElement("canvas");
    // 2× normally; cap large charts at 16MP and 8192px per side.
    const scale = Math.min(2, 8192 / Math.max(image.width, image.height), Math.sqrt(16_000_000 / (image.width * image.height)));
    canvas.width = Math.round(image.width * scale); canvas.height = Math.round(image.height * scale);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas unavailable");
    context.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob(result => result?.type === "image/png" ? resolve(result) : reject(new Error("PNG export unavailable")), "image/png"));
  } finally { URL.revokeObjectURL(url); }
}

async function richHtml(png: Blob, image: ChartImage) {
  const bytes = new Uint8Array(await png.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return new Blob([`<p><img src="data:image/png;base64,${btoa(binary)}" alt="${escape(image.title)}" /></p><p><a href="${escape(image.url)}">${escape(image.title)} — Neuro Atlas</a></p>`], { type: "text/html" });
}

/** Start the native write in the gesture, with promise-valued representations (Safari). */
export async function copyChartImage(image: ChartImage) {
  if (typeof ClipboardItem === "undefined" || !navigator.clipboard?.write || (ClipboardItem.supports && (!ClipboardItem.supports("image/png") || !ClipboardItem.supports("text/plain")))) throw new Error("Image clipboard unavailable");
  const png = chartPng(image);
  const data: Record<string, Blob | Promise<Blob>> = { "image/png": png, "text/plain": new Blob([image.url], { type: "text/plain" }) };
  if (!ClipboardItem.supports || ClipboardItem.supports("text/html")) data["text/html"] = png.then(blob => richHtml(blob, image));
  // A denied write can reject before the deferred image. Always consume rejections.
  for (const value of Object.values(data)) if (value instanceof Promise) void value.catch(() => {});
  await navigator.clipboard.write([new ClipboardItem(data)]);
}

/** Same clipboard payload as copyChartImage, for an image that is still being prepared.
 * The write starts synchronously inside the click, so transient activation is kept. */
export async function copyDeferredChartImage(image: Promise<ChartImage>) {
  if (typeof ClipboardItem === "undefined" || !navigator.clipboard?.write || (ClipboardItem.supports && (!ClipboardItem.supports("image/png") || !ClipboardItem.supports("text/plain")))) {
    void image.catch(() => {});
    throw new Error("Image clipboard unavailable");
  }
  const png = image.then(chartPng);
  const data: Record<string, Promise<Blob>> = { "image/png": png, "text/plain": image.then(ready => new Blob([ready.url], { type: "text/plain" })) };
  if (!ClipboardItem.supports || ClipboardItem.supports("text/html")) data["text/html"] = Promise.all([png, image]).then(([blob, ready]) => richHtml(blob, ready));
  for (const value of Object.values(data)) void value.catch(() => {});
  await navigator.clipboard.write([new ClipboardItem(data)]);
}

export async function downloadChartImage(image: ChartImage) {
  const png = await chartPng(image);
  const url = URL.createObjectURL(png);
  const link = document.createElement("a");
  link.href = url; link.download = image.filename;
  document.body.append(link);
  try { link.click(); } finally { link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
}

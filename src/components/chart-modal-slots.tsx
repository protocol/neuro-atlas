"use client";

import { Children, createElement, createContext, isValidElement, useContext, useId, useLayoutEffect, useRef, useState, type DetailsHTMLAttributes, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { ChartView } from "@/lib/standalone-chart-state";

/**
 * Pop-out layout regions. A chart's own components decide what belongs where;
 * ChartModal owns the regions: header actions, a reading column, a
 * "Sources & data" column and a full-width data row below them.
 * Outside a pop-out (cards, standalone renders) content stays inline.
 */
export type ModalSlotKind = "actions" | "reading" | "sources" | "data";
export type ModalSlots = Partial<Record<ModalSlotKind, HTMLElement | null>>;
export const ModalSlotsContext = createContext<ModalSlots | null>(null);
// Standalone charts stay inline in document order, including their SSR evidence.
export const InlineChartDetail = createContext(false);
export const DeepInspectorContext = createContext<{ pointTarget: HTMLElement | null; revision: string; chartVisible: boolean } | null>(null);
const graphViews = ["chart", "data"] as const;

/** Only the primary dedicated page uses these targets. The real renderer owns
 * every evidence node, with ModalSlot's inline SSR fallback retained below. */
export function DedicatedChartSupport({ children, heading, title, state, view, setView, comments }: {
  children: ReactNode; heading: ReactNode; title: string; state: string; view: ChartView; setView: (view: ChartView) => void; comments?: ReactNode;
}) {
  const id = useId();
  const [slots, setSlots] = useState<ModalSlots>({});
  const [pointTarget, setPointTarget] = useState<HTMLElement | null>(null);
  const refs = useRef<Partial<Record<ModalSlotKind, (node: HTMLElement | null) => void>>>({});
  const slotRef = (kind: ModalSlotKind) => refs.current[kind] ??= (node: HTMLElement | null) =>
    setSlots(previous => previous[kind] === node ? previous : { ...previous, [kind]: node });
  const [tab, setTab] = useState("sources");
  const viewTabs = useRef<(HTMLButtonElement | null)[]>([]);
  const showingData = !!slots.data && view === "data";
  const [hidden, setHidden] = useState(false);
  const reopen = useRef<HTMLButtonElement>(null);
  const hide = useRef<HTMLButtonElement>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const focusAfterToggle = useRef(false);
  useLayoutEffect(() => {
    if (focusAfterToggle.current) (hidden ? reopen : hide).current?.focus();
    focusAfterToggle.current = false;
  }, [hidden]);
  const tabs = [{ id: "sources", label: "Sources", kind: "sources" }, { id: "method", label: "Method", kind: "reading" }] as const;
  return <DeepInspectorContext.Provider value={{ pointTarget, revision: `${view}:${state}`, chartVisible: !showingData }}>
    <ModalSlotsContext.Provider value={slots}>
      <div className="pc-detail graph-detail metrics-index graph-deep-layout" data-deep-layout data-inspector-hidden={hidden || undefined} data-chart-state={state}>
        <div className="graph-chart-column" data-graph-main>
          <header>{heading}
            <div className="graph-view-toolbar">
              <div className="graph-view-tabs" role="tablist" aria-label="Chart view" hidden={!slots.data}>
                {graphViews.map((item, index) => <button key={item} ref={node => { viewTabs.current[index] = node; }} type="button" role="tab"
                  data-graph-view-tab={item} id={`${id}-view-${item}`} aria-controls={`${id}-${item}-panel`}
                  aria-selected={view === item} tabIndex={view === item ? 0 : -1} onClick={() => setView(item)}
                  onKeyDown={event => {
                    const next = event.key === "Home" ? 0 : event.key === "End" ? graphViews.length - 1
                      : event.key === "ArrowRight" ? (index + 1) % graphViews.length
                      : event.key === "ArrowLeft" ? (index + graphViews.length - 1) % graphViews.length : null;
                    if (next === null) return;
                    event.preventDefault(); setView(graphViews[next]); viewTabs.current[next]?.focus();
                  }}>{item === "chart" ? "Chart" : "Data"}</button>)}
              </div>
              <div className="graph-view-actions" data-primary-view={view} ref={slotRef("actions")} />
              {comments && <div className="graph-view-comments">{comments}</div>}
            </div>
            <button ref={reopen} type="button" data-inspector-reopen hidden={!hidden} aria-controls={`${id}-inspector`} aria-expanded={!hidden}
              onClick={() => { focusAfterToggle.current = true; setHidden(false); }}>Sources &amp; context ↗</button>
          </header>
          {/* Keep the renderer and its settings mounted: only the active face is exposed. */}
          <div id={`${id}-chart-panel`} data-graph-chart hidden={showingData}
            role={slots.data ? "tabpanel" : undefined} aria-labelledby={slots.data ? `${id}-view-chart` : undefined} tabIndex={slots.data ? 0 : undefined}>
            {children}
          </div>
          <div id={`${id}-data-panel`} className="graph-data" data-graph-data role="tabpanel"
            aria-labelledby={`${id}-view-data`} tabIndex={0} hidden={!showingData}>
            <div className="mx-data" data-graph-data-content ref={slotRef("data")} />
          </div>
        </div>
        <div className="graph-inspector-column" data-graph-inspector-column hidden={hidden}>
        <aside id={`${id}-inspector`} className="graph-inspector" data-deep-inspector data-graph-inspector hidden={hidden} aria-label="Sources & context">
          <div className="graph-inspector-heading"><h2>Sources &amp; context</h2>
            <button ref={hide} type="button" aria-label="Hide sources panel" onClick={() => { focusAfterToggle.current = true; setHidden(true); }}>×</button>
          </div><p className="graph-inspector-kicker">{title}</p>
          <section className="graph-point-inspector" aria-label="Point details" hidden={showingData}>
            <div ref={setPointTarget} data-inspector-point-destination />
            <div className="graph-point-placeholder"><h3>Point details</h3><p>Hover or select a point to see its dates and evidence.</p></div>
          </section>
          <div className="graph-inspector-tabs" role="tablist" aria-label="Evidence views">
            {tabs.map((item, index) => <button ref={node => { tabRefs.current[index] = node; }} data-inspector-tab={item.id} key={item.id} id={`${id}-tab-${item.id}`} type="button" role="tab"
              aria-selected={tab === item.id} aria-controls={`${id}-pane-${item.id}`} tabIndex={tab === item.id ? 0 : -1}
              onClick={() => setTab(item.id)} onKeyDown={event => {
                const next = event.key === "ArrowRight" ? (index + 1) % tabs.length : event.key === "ArrowLeft" ? (index + tabs.length - 1) % tabs.length
                  : event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : null;
                if (next === null) return;
                event.preventDefault(); setTab(tabs[next].id); tabRefs.current[next]?.focus();
              }}>{item.label}</button>)}
          </div>
          {tabs.map(item => <section key={item.id} id={`${id}-pane-${item.id}`} role="tabpanel"
            aria-labelledby={`${id}-tab-${item.id}`} data-evidence-pane={item.id} data-inspector-panel={item.id} hidden={tab !== item.id} tabIndex={0}>
            <div className={item.kind === "sources" ? "mx-sources" : "mx-left"} ref={slotRef(item.kind)} />
          </section>)}
        </aside>
        </div>
      </div>
    </ModalSlotsContext.Provider>
  </DeepInspectorContext.Provider>;
}


/** Reuse the merged reading/source/table layout without a dialog. Until the
 * client targets mount, evidence remains inline so server HTML never loses it. */
export function StandaloneChartSupport({ children, state }: { children: ReactNode; state: string }) {
  const [slots, setSlots] = useState<ModalSlots>({});
  const refs = useRef<Partial<Record<ModalSlotKind, (node: HTMLElement | null) => void>>>({});
  const slotRef = (kind: ModalSlotKind) => refs.current[kind] ??= (node: HTMLElement | null) =>
    setSlots(previous => previous[kind] === node ? previous : { ...previous, [kind]: node });
  return <ModalSlotsContext.Provider value={slots}>
    <div className="pc-detail graph-detail metrics-index" data-chart-state={state}>
      {children}
      <div className="mx-grid">
        <div className="mx-left" ref={slotRef("reading")} />
        <aside className="mx-right" aria-label="Source notes"><h3 className="mx-k">Source notes</h3><div className="mx-sources" ref={slotRef("sources")} /></aside>
      </div>
      <div className="mx-data" ref={slotRef("data")} />
    </div>
  </ModalSlotsContext.Provider>;
}

export function ModalSlot({ kind, children, modalOnly = false }: { kind: ModalSlotKind; children: ReactNode; modalOnly?: boolean }) {
  const slots = useContext(ModalSlotsContext);
  const inline = useContext(InlineChartDetail);
  const target = slots?.[kind];
  if (target) return createPortal(children, target);
  // Inside a pop-out whose region is still mounting, wait one commit rather than flash inline.
  if ((slots && !inline) || (modalOnly && !inline)) return null;
  return <>{children}</>;
}

export const ModalReading = ({ children }: { children: ReactNode }) => <ModalSlot kind="reading">{children}</ModalSlot>;
export const ModalSources = ({ children, modalOnly }: { children: ReactNode; modalOnly?: boolean }) => <ModalSlot kind="sources" modalOnly={modalOnly}>{children}</ModalSlot>;
export function ModalData({ children, captionOwnsHeading = false }: { children: ReactNode; captionOwnsHeading?: boolean }) {
  const inspector = useContext(DeepInspectorContext);
  const slots = useContext(ModalSlotsContext);
  let content = children;
  // Families own their real bodies: ModalTable, draft, Trends and publication
  // emit an immediate <details>; timeline emits a plain list; recording emits
  // two separate bodies with meaningful provenance nested further inside.
  // Remove only that immediate entry gate once the Data view target mounts.
  // Before then (including SSR), keep the original usable inline disclosure.
  if (inspector && slots?.data && isValidElement<DetailsHTMLAttributes<HTMLDetailsElement>>(children) && children.type === "details") {
    const props = { ...children.props };
    delete props.open;
    delete props.onToggle;
    content = createElement("section", props, Children.map(children.props.children, child =>
      isValidElement<{ children?: ReactNode }>(child) && child.type === "summary"
        ? captionOwnsHeading ? null : <h3 className="graph-data-heading">{child.props.children}</h3> : child));
  }
  return <ModalSlot kind="data">{content}</ModalSlot>;
}

/** Additional source cards are authored beside the original family evidence,
 * never scraped/cloned out of tables or mounted in exports/peer previews. */
export function InspectorSources({ children }: { children: ReactNode }) {
  const inspector = useContext(DeepInspectorContext);
  return inspector ? <ModalSources><div className="graph-source-records">{children}</div></ModalSources> : null;
}

/** Evidence formerly inline (e.g. the event list) only moves on deep pages. */
export function InspectorData({ children }: { children: ReactNode }) {
  const inspector = useContext(DeepInspectorContext);
  return inspector ? <ModalData>{children}</ModalData> : <>{children}</>;
}

/** Scrolling belongs to the real plot, not the document or the export SVG. */
export function InspectorPlot({ children, label, enabled = true, forceScroll = false }: { children: ReactNode; label: string; enabled?: boolean; forceScroll?: boolean }) {
  const inspector = useContext(DeepInspectorContext);
  return enabled && (inspector || forceScroll) ? <div className="graph-plot-scroll" data-inspector-plot-scroll role="region" aria-label={label} tabIndex={0}>{children}</div> : <>{children}</>;
}

/** A source table with a native disclosure fallback outside the dedicated Data view. */
export function ModalTable({ summary, children, className }: { summary: ReactNode; children: ReactNode; className?: string }) {
  // These source tables already carry the same accessible caption. In the wide
  // Data view, keep that caption instead of repeating the old disclosure title.
  return <ModalData captionOwnsHeading><details className={`mx-table${className ? ` ${className}` : ""}`}><summary>{summary}</summary>{children}</details></ModalData>;
}

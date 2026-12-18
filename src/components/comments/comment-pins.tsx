"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { CommentPin } from "@/lib/comments/contracts";

type Pin = { id: string; pin: CommentPin; author: string; hot: boolean };
type Box = { left: number; top: number; width: number; height: number };

/** The chart's main plot: the first sizeable SVG that is not inside a closed disclosure or hidden pane. */
function plotOf(root: HTMLElement) {
  return Array.from(root.querySelectorAll<SVGSVGElement>("svg")).find(svg => {
    if (svg.closest("details:not([open]), [hidden], .atlas-comment-pins")) return false;
    const box = svg.getBoundingClientRect();
    return box.width > 200 && box.height > 80;
  }) ?? null;
}
const CONTROL = "a, button, input, select, textarea, summary, label, [role='button'], [role='tab'], [data-comment-pin]";

/**
 * Numbered pins over the chart, plus a ghost pin that follows the cursor so commenters see they can drop one.
 * Pins are stored as fractions of the plot box, so they survive resizes. A click places a pin; a drag (the chart's
 * own range comparison) never does.
 */
export function CommentPins({ root, pins, pending, canPlace, onPlace, onPinEnter, onPinLeave, onPinClick }: {
  root: () => HTMLElement | null; pins: Pin[]; pending: CommentPin | null; canPlace: boolean;
  onPlace: (pin: CommentPin) => void; onPinEnter: (id: string) => void; onPinLeave: () => void; onPinClick: (id: string) => void;
}) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  const [box, setBox] = useState<Box | null>(null);
  const [ghost, setGhost] = useState<{ x: number; y: number } | null>(null);
  const place = useRef(onPlace);
  useEffect(() => { place.current = onPlace; }, [onPlace]);

  useEffect(() => {
    let frame = 0, element: HTMLElement | null = null;
    const measure = () => {
      element = root();
      setHost(previous => previous === element ? previous : element);
      const plot = element && plotOf(element);
      if (!element || !plot) { setBox(null); return; }
      const outer = element.getBoundingClientRect(), inner = plot.getBoundingClientRect();
      const next = { left: inner.left - outer.left + element.scrollLeft, top: inner.top - outer.top + element.scrollTop, width: inner.width, height: inner.height };
      setBox(previous => previous && Math.abs(previous.left - next.left) + Math.abs(previous.top - next.top) + Math.abs(previous.width - next.width) + Math.abs(previous.height - next.height) < 0.5 ? previous : next);
    };
    const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(measure); };
    schedule();
    const observer = new ResizeObserver(schedule);
    const start = window.setInterval(() => { const el = root(); if (el) { observer.observe(el); schedule(); window.clearInterval(start); } }, 100);
    window.addEventListener("resize", schedule);
    return () => { cancelAnimationFrame(frame); window.clearInterval(start); observer.disconnect(); window.removeEventListener("resize", schedule); };
  }, [root]);

  useEffect(() => {
    if (!host || !canPlace) return;
    let down: [number, number] | null = null;
    const inside = (event: MouseEvent) => {
      const plot = plotOf(host); if (!plot) return null;
      const b = plot.getBoundingClientRect();
      if (event.clientX < b.left || event.clientX > b.right || event.clientY < b.top || event.clientY > b.bottom) return null;
      return { x: (event.clientX - b.left) / b.width, y: (event.clientY - b.top) / b.height };
    };
    const pointerdown = (event: PointerEvent) => { down = [event.clientX, event.clientY]; setGhost(null); };
    const click = (event: MouseEvent) => {
      if (!down || Math.hypot(event.clientX - down[0], event.clientY - down[1]) > 4) return;
      if ((event.target as Element | null)?.closest(CONTROL)) return;
      const at = inside(event); if (at) place.current({ x: +at.x.toFixed(4), y: +at.y.toFixed(4) });
    };
    const move = (event: PointerEvent) => {
      if (event.buttons || (event.target as Element | null)?.closest(CONTROL)) { setGhost(null); return; }
      setGhost(inside(event));
    };
    const leave = () => setGhost(null);
    host.addEventListener("pointerdown", pointerdown, true);
    host.addEventListener("click", click);
    host.addEventListener("pointermove", move);
    host.addEventListener("pointerleave", leave);
    return () => { host.removeEventListener("pointerdown", pointerdown, true); host.removeEventListener("click", click); host.removeEventListener("pointermove", move); host.removeEventListener("pointerleave", leave); };
  }, [host, canPlace]);

  if (!host || !box) return null;
  const at = (p: CommentPin) => ({ left: `${p.x * 100}%`, top: `${p.y * 100}%` });
  return createPortal(<div className="atlas-comment-pins" style={box} data-comment-pins>
    {pins.map((p, i) => <button key={p.id} type="button" data-comment-pin className={`atlas-comment-pin${p.hot ? " is-hot" : ""}`} style={at(p.pin)}
      aria-label={`Comment ${i + 1} by ${p.author}`} title={`${p.author}: comment ${i + 1}`}
      onMouseEnter={() => onPinEnter(p.id)} onMouseLeave={onPinLeave} onClick={() => onPinClick(p.id)}>{i + 1}</button>)}
    {pending && <span className="atlas-comment-pin is-pending" style={at(pending)} aria-hidden="true">+</span>}
    {ghost && canPlace && <span className="atlas-comment-ghost" style={at(ghost)} aria-hidden="true"><span className="atlas-comment-pin is-pending">+</span><em>Click to comment</em></span>}
  </div>, host);
}

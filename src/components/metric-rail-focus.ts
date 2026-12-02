import type { FocusEvent } from "react";

/** Reveal keyboard-focused cards locally without moving a pressed pointer target. */
export function revealFocusedTile(event: FocusEvent<HTMLDivElement>) {
  if (event.target.closest("dialog[open]") || event.target.matches(":active")) return;
  const rail = event.currentTarget;
  const tile = event.target.closest<HTMLElement>("article");
  if (!tile || !rail.clientWidth) return;
  const viewportLeft = rail.getBoundingClientRect().left + rail.clientLeft;
  const viewportRight = viewportLeft + rail.clientWidth;
  const bounds = tile.getBoundingClientRect();
  if (bounds.left < viewportLeft) rail.scrollLeft += bounds.left - viewportLeft;
  else if (bounds.right > viewportRight) rail.scrollLeft += bounds.right - viewportRight;
}

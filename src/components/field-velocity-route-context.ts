"use client";
import { createContext, useContext } from "react";
import { graphNavigationHref } from "@/lib/field-velocity/graph-navigation";

// Outside the routes, the chart components still support their embedded dialog layout.
export const FieldVelocityRouteContext = createContext<string | null>(null);
// Peer previews share/export their intended view, not unrelated state on the primary page.
export const GraphPreviewSourceContext = createContext<((current: string) => string) | null>(null);
export function useGraphHref(anchor: string) {
  const current = useContext(FieldVelocityRouteContext);
  return !current || /\/field-velocity\/?$/.test(new URL(current).pathname) ? undefined : graphNavigationHref(anchor, current);
}

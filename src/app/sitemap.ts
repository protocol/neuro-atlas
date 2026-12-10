import type { MetadataRoute } from "next";
import { atlasCanonicalUrl, atlasIndexable, atlasSiteUrl } from "@/lib/atlas-metadata";
import { FIELD_VELOCITY_GRAPHS, graphPath } from "@/data/field-velocity-links";

export default function sitemap(): MetadataRoute.Sitemap {
  const origin = atlasSiteUrl;
  if (!origin || !atlasIndexable) return [];
  // Redirect-only routes, query/filter permutations and chart hashes are excluded.
  return ["/", "/milestones", "/funding", "/field-velocity", "/methodology", ...FIELD_VELOCITY_GRAPHS.map(graphPath)].map(path => ({
    url: atlasCanonicalUrl(path, origin),
  }));
}

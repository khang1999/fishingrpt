import type { MetadataRoute } from "next";

import { indexableSpots, spotPath } from "@/lib/catalog";
import { absoluteUrl } from "@/lib/site";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const pages = ["/", "/explore/", "/map/", "/data-sources/", "/about/"].map((path) => ({
    url: absoluteUrl(path),
    changeFrequency: "monthly" as const,
    priority: path === "/" ? 1 : 0.5,
  }));
  const spots = indexableSpots().map((spot) => ({
    url: absoluteUrl(spotPath(spot)),
    changeFrequency: "daily" as const,
    priority: 0.8,
  }));
  return [...pages, ...spots];
}

import type { MetadataRoute } from "next";

import { SPOTS, spotPath } from "@/lib/catalog";

export const dynamic = "force-static";

const ORIGIN = "https://fishingrpt.com";

export default function sitemap(): MetadataRoute.Sitemap {
  const pages = ["/", "/explore/", "/map/", "/data-sources/", "/about/"].map((path) => ({
    url: `${ORIGIN}${path}`,
    changeFrequency: "monthly" as const,
    priority: path === "/" ? 1 : 0.5,
  }));
  const spots = SPOTS.map((spot) => ({
    url: `${ORIGIN}${spotPath(spot)}`,
    changeFrequency: "daily" as const,
    priority: 0.8,
  }));
  return [...pages, ...spots];
}

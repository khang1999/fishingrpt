import type { MetadataRoute } from "next";

import { CITIES, indexableSpots, spotPath } from "@/lib/catalog";
import { cityPath, countries, countryPath, statePath, statesInCountry } from "@/lib/catalog/hierarchy";
import { ARTICLES, articlePath } from "@/lib/learn/articles";
import { absoluteUrl } from "@/lib/site";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const pages = ["/", "/explore/", "/map/", "/data-sources/", "/about/", "/privacy/"].map((path) => ({
    url: absoluteUrl(path),
    changeFrequency: "monthly" as const,
    priority: path === "/" ? 1 : 0.5,
  }));
  const spots = indexableSpots().map((spot) => ({
    url: absoluteUrl(spotPath(spot)),
    changeFrequency: "daily" as const,
    priority: 0.8,
  }));
  // Directories are listed only when they lead to at least one indexable location
  const listed = new Set(indexableSpots().flatMap((s) => [countryPath(s.countrySlug), statePath(s), cityPath(s)]));
  const directories = [
    ...countries().map((c) => countryPath(c.countrySlug)),
    ...countries().flatMap((c) => statesInCountry(c.countrySlug).map(statePath)),
    ...CITIES.map(cityPath),
  ]
    .filter((path) => listed.has(path))
    .map((path) => ({ url: absoluteUrl(path), changeFrequency: "weekly" as const, priority: 0.6 }));
  const published = ARTICLES.filter((a) => a.status === "published");
  const learn = published.length
    ? ["/learn/", ...published.map((a) => articlePath(a.slug))].map((path) => ({
        url: absoluteUrl(path),
        changeFrequency: "monthly" as const,
        priority: 0.5,
      }))
    : [];
  return [...pages, ...directories, ...spots, ...learn];
}

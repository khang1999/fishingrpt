import { isIndexableBuild } from "@/lib/site";
import type { LocalDate } from "@/lib/types";

export interface ArticleMeta {
  slug: string;
  title: string;
  description: string;
  /** Drafts are noindex, left out of the sitemap, and listed only outside production. */
  status: "draft" | "published";
  published: LocalDate;
  updated?: LocalDate;
}

export const ARTICLES: readonly ArticleMeta[] = [
  {
    slug: "how-to-read-a-tide-chart",
    title: "How to read a tide chart",
    description:
      "What the curve, the high and low marks, the datum and negative tides on a tide chart mean, and how far to trust a prediction.",
    status: "draft",
    published: "2026-11-30",
  },
  {
    slug: "major-and-minor-fishing-times",
    title: "Major and minor fishing times explained",
    description:
      "How solunar major and minor periods are calculated from the moon's position, why they move every day, and what they can and cannot tell you.",
    status: "draft",
    published: "2026-11-30",
  },
  {
    slug: "high-tide-low-tide-and-slack-water",
    title: "High tide, low tide and slack water",
    description:
      "Why slack water often does not line up with high and low tide, and how anglers use moving and still water around a tide change.",
    status: "draft",
    published: "2026-11-30",
  },
];

export const articlePath = (slug: string) => `/learn/${slug}/`;

export function getArticle(slug: string): ArticleMeta | undefined {
  return ARTICLES.find((a) => a.slug === slug);
}

/** Articles to link to: published ones, plus drafts in builds that are not indexed. */
export function listedArticles(): ArticleMeta[] {
  return isIndexableBuild() ? ARTICLES.filter((a) => a.status === "published") : [...ARTICLES];
}

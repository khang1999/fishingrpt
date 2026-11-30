import type { Metadata } from "next";

import { SITE_NAME } from "@/lib/site";

import { ogImage } from "./og";

export const DEFAULT_TITLE = "Fishing Report — Tides, Fishing Times & Weather";
export const DEFAULT_DESCRIPTION =
  "Tide predictions, solunar fishing times, wind and weather for coastal fishing locations.";

interface PageMetadataInput {
  /** Page title; the layout appends the site name unless `absolute` is set. */
  title: string;
  absolute?: boolean;
  description: string;
  path: string;
  image?: ReturnType<typeof ogImage>;
  noindex?: boolean;
}

/**
 * Complete metadata for one page. Next replaces, rather than merges, a parent's
 * openGraph and twitter objects, so every page sets all of their fields.
 */
export function pageMetadata({
  title,
  absolute = false,
  description,
  path,
  image = ogImage(),
  noindex = false,
}: PageMetadataInput): Metadata {
  return {
    title: absolute ? { absolute: title } : title,
    description,
    alternates: { canonical: path },
    openGraph: {
      title,
      description,
      url: path,
      type: "website",
      siteName: SITE_NAME,
      locale: "en_US",
      images: [image],
    },
    twitter: { card: "summary_large_image", title, description, images: [image.url] },
    // A non-indexable build is already noindex for every page through the root layout
    ...(noindex ? { robots: { index: false, follow: true } } : {}),
  };
}

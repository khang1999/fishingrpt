import type { Metadata } from "next";

import { pageMetadata } from "@/lib/seo/metadata";

export const metadata: Metadata = pageMetadata({
  title: "Location Forecast",
  description: "Fishing times, tides, and weather forecast for this location.",
  path: "/place/",
  noindex: true, // Dynamic places are not indexed
});

export default function PlaceLayout({ children }: { children: React.ReactNode }) {
  return children;
}

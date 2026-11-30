import type { Metadata } from "next";

import { MapWorkspace } from "@/components/map/MapWorkspace";
import { pageMetadata } from "@/lib/seo/metadata";

export const metadata: Metadata = pageMetadata({
  title: "Fishing locations map",
  description: "Map of coastal fishing locations with tide, fishing time and weather forecasts.",
  path: "/map/",
});

export default function MapPage() {
  return <MapWorkspace />;
}

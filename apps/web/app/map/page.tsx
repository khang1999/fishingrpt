import type { Metadata } from "next";

import { MapWorkspace } from "@/components/map/MapWorkspace";

export const metadata: Metadata = {
  title: "Fishing locations map",
  description: "Map of coastal fishing locations with tide, fishing time and weather forecasts.",
  alternates: { canonical: "/map/" },
};

export default function MapPage() {
  return <MapWorkspace />;
}

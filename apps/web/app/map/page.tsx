import type { Metadata } from "next";

import { MapWorkspace } from "@/components/map/MapWorkspace";

export const metadata: Metadata = {
  title: "Fishing locations map",
};

export default function MapPage() {
  return <MapWorkspace />;
}

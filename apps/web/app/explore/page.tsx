import type { Metadata } from "next";

import { DiscoveryWorkspace } from "@/components/discovery/DiscoveryWorkspace";

export const metadata: Metadata = {
  title: "Explore fishing locations",
};

export default function ExplorePage() {
  return <DiscoveryWorkspace />;
}

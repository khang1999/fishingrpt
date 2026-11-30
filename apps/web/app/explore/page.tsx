import type { Metadata } from "next";

import { DiscoveryWorkspace } from "@/components/discovery/DiscoveryWorkspace";

export const metadata: Metadata = {
  title: "Explore fishing locations",
  description: "Find a coastal fishing location by name, city or ZIP code, or browse featured destinations.",
  alternates: { canonical: "/explore/" },
};

export default function ExplorePage() {
  return <DiscoveryWorkspace />;
}

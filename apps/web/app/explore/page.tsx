import type { Metadata } from "next";

import { DiscoveryWorkspace } from "@/components/discovery/DiscoveryWorkspace";
import { pageMetadata } from "@/lib/seo/metadata";

export const metadata: Metadata = pageMetadata({
  title: "Explore fishing locations",
  description: "Find a coastal fishing location by name, city or ZIP code, or browse featured destinations.",
  path: "/explore/",
});

export default function ExplorePage() {
  return <DiscoveryWorkspace />;
}

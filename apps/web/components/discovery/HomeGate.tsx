"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { getSpot, spotPath } from "@/lib/catalog";
import { usePreferences } from "@/lib/prefs/PreferencesProvider";

import { DiscoveryWorkspace } from "./DiscoveryWorkspace";

/**
 * `/` restores the last viewed location with today's date, or shows discovery
 * to first-time visitors. Replace keeps Back from bouncing through `/`.
 */
export function HomeGate() {
  const router = useRouter();
  const { hydrated, lastViewed } = usePreferences();
  const target = hydrated && lastViewed ? getSpot(lastViewed) : undefined;

  useEffect(() => {
    if (target) router.replace(spotPath(target));
  }, [target, router]);

  if (!hydrated || target) return <div aria-busy className="min-h-[60dvh]" />;
  return <DiscoveryWorkspace />;
}

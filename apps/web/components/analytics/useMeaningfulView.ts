"use client";

import { useEffect, useRef, type RefObject } from "react";

import { useLocationScope } from "@/lib/analytics/location-scope";
import { locationProperties } from "@/lib/analytics/properties";
import { shouldEmit, track } from "@/lib/analytics/track";

type ViewEvent = "weekly_forecast_viewed" | "wind_forecast_viewed" | "weather_forecast_viewed";

function stayedInView(entry: IntersectionObserverEntry): boolean {
  return entry.isIntersecting && (entry.intersectionRatio >= 0.35 || entry.intersectionRect.height >= 180);
}

/**
 * Fires once when a section stays substantially on screen for a second.
 * Scrolling past, or a section that is still loading, does not count.
 */
export function useMeaningfulView(enabled: boolean, event: ViewEvent, featureName: string): RefObject<HTMLElement | null> {
  const location = useLocationScope();
  const ref = useRef<HTMLElement | null>(null);
  const locationId = location?.id ?? null;

  useEffect(() => {
    const node = ref.current;
    if (!enabled || !location || !node) return;
    let timer = 0;
    let fired = false;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry || fired) return;
        if (stayedInView(entry)) {
          window.clearTimeout(timer);
          timer = window.setTimeout(() => {
            if (fired) return;
            fired = true;
            observer.disconnect();
            if (!shouldEmit(`${event}:${location.id}`)) return;
            track(event, { ...locationProperties(location), feature_name: featureName });
          }, 1000);
        } else {
          window.clearTimeout(timer);
        }
      },
      { threshold: [0, 0.1, 0.25, 0.5] },
    );
    observer.observe(node);
    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
    };
  }, [enabled, location, locationId, event, featureName]);

  return ref;
}

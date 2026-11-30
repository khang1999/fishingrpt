"use client";

import { useCallback, useSyncExternalStore } from "react";

/** Matches the Tailwind `lg` breakpoint, where the sidebar and side panel appear. */
export const DESKTOP_QUERY = "(min-width: 1024px)";

/** Live result of a media query. Before hydration it reports `serverValue`. */
export function useMediaQuery(query: string, serverValue = false): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => serverValue,
  );
}

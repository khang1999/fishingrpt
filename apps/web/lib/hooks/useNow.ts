"use client";

import { useEffect, useState } from "react";

/**
 * The current time, refreshed on an interval. Null during prerender and the
 * first client render, so time-dependent output never mismatches the static HTML.
 */
export function useNow(intervalMs = 60_000): number | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

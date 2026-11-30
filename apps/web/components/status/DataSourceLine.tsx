"use client";

import { formatAge } from "@/lib/format/time";
import type { DatasetState } from "@/lib/hooks/dataset-state";
import { useNow } from "@/lib/hooks/useNow";
import type { DataSource } from "@/lib/types";

export function describeSource(source: DataSource): string {
  const station = source.stationName
    ? source.stationId
      ? `${source.stationName} (${source.stationId})`
      : source.stationName
    : null;
  const nearby = source.isNearbyStation && source.distanceKm !== null ? `, ${source.distanceKm} km away` : "";
  return [source.provider, station ? `${station}${nearby}` : null, source.kind].filter(Boolean).join(" · ");
}

/** Unobtrusive provenance for the datasets a section is drawn from. */
export function DataSourceLine({
  items,
  suffix,
}: {
  items: { label: string; state: DatasetState<unknown>; extra?: string }[];
  suffix?: string;
}) {
  const now = useNow();
  const parts = items.flatMap(({ label, state, extra }) => {
    if (state.status === "loading") return [`${label}: loading`];
    if (state.status !== "available" && state.status !== "stale") return [];
    const age =
      state.status === "stale" && now !== null
        ? `, out of date, updated ${formatAge(Date.parse(state.meta.fetchedAt), now)}`
        : "";
    return [`${label}: ${state.meta.sources.map(describeSource).join("; ")}${extra ? `, ${extra}` : ""}${age}`];
  });
  if (parts.length === 0 && !suffix) return null;
  return <p className="text-xs leading-relaxed text-ink-muted">{[...parts, suffix].filter(Boolean).join(" — ")}</p>;
}

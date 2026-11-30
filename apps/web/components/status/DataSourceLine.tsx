"use client";

import type { DataSource } from "@/lib/types";
import type { DatasetState } from "@/lib/hooks/dataset-state";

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
  const parts = items.flatMap(({ label, state, extra }) =>
    state.status === "available" || state.status === "stale"
      ? [`${label}: ${state.meta.sources.map(describeSource).join("; ")}${extra ? `, ${extra}` : ""}`]
      : [],
  );
  if (parts.length === 0 && !suffix) return null;
  return <p className="text-xs leading-relaxed text-ink-muted">{[...parts, suffix].filter(Boolean).join(" — ")}</p>;
}

import { formatAge } from "@/lib/format/time";
import type { DatasetState } from "@/lib/hooks/dataset-state";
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

export interface SourceItem {
  label: string;
  state: DatasetState<unknown>;
  extra?: string;
}

/** One "Label: provider · station · kind" line per dataset that has loaded or is loading. */
export function sourceLines(items: SourceItem[], now: number | null): string[] {
  return items.flatMap(({ label, state, extra }) => {
    if (state.status === "loading") return [`${label}: loading`];
    if (state.status !== "available" && state.status !== "stale") return [];
    const age =
      state.status === "stale" && now !== null
        ? `, out of date, updated ${formatAge(Date.parse(state.meta.fetchedAt), now)}`
        : "";
    return [`${label}: ${state.meta.sources.map(describeSource).join("; ")}${extra ? `, ${extra}` : ""}${age}`];
  });
}

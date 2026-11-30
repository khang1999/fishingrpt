"use client";

import { Clock } from "lucide-react";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { DATASET_LABELS, type DatasetName } from "@/lib/api";
import { formatAge } from "@/lib/format/time";
import { useForecastDatasets } from "@/lib/hooks/forecast";
import type { DatasetState } from "@/lib/hooks/dataset-state";

/** Age of the forecast data, with per-dataset detail on hover. */
export function DataFreshnessIndicator({ now }: { now: number | null }) {
  const datasets = useForecastDatasets();
  const entries = Object.entries(datasets) as [DatasetName, DatasetState<unknown>][];
  const loaded = entries.flatMap(([name, state]) =>
    state.status === "available" || state.status === "stale" ? [{ name, state }] : [],
  );

  if (now === null || loaded.length === 0) {
    return <span className="text-xs text-ink-muted">Loading forecast…</span>;
  }

  const anyStale = loaded.some(({ state }) => state.status === "stale");
  const newest = Math.max(...loaded.map(({ state }) => ("meta" in state ? Date.parse(state.meta.fetchedAt) : 0)));

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          className="inline-flex items-center gap-1.5 rounded-sm text-xs text-ink-secondary hover:text-ink"
        >
          <Clock aria-hidden className="size-3.5" strokeWidth={1.75} />
          {anyStale ? "Some data is out of date" : `Updated ${formatAge(newest, now)}`}
        </button>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs">
        <ul className="space-y-0.5">
          {entries.map(([name, state]) => (
            <li key={name}>
              {DATASET_LABELS[name]}:{" "}
              {state.status === "available" || state.status === "stale"
                ? `${state.status === "stale" ? "out of date, " : ""}updated ${formatAge(Date.parse(state.meta.fetchedAt), now)}`
                : state.status === "loading"
                  ? "loading"
                  : state.status === "unavailable"
                    ? "not available"
                    : "could not be loaded"}
            </li>
          ))}
        </ul>
      </TooltipContent>
    </Tooltip>
  );
}

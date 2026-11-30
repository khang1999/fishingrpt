"use client";

import type { DatasetName } from "@/lib/api";
import { useAstronomy, useTides, useWater, useWeather } from "@/lib/hooks/forecast";
import { cn } from "@/lib/utils";

interface SectionPlaceholderProps {
  height: number;
  label: string;
  dataset: DatasetName;
  className?: string;
}

const HOOKS = {
  tides: useTides,
  astronomy: useAstronomy,
  weather: useWeather,
  water: useWater,
} satisfies Record<DatasetName, () => { status: string }>;

/** Reserves the final footprint of a section and reports its dataset's state until the section is built. */
export function SectionPlaceholder({ height, label, dataset, className }: SectionPlaceholderProps) {
  const state = HOOKS[dataset]();
  return (
    <div
      data-dataset={dataset}
      data-status={state.status}
      className={cn("rounded-sm bg-surface-sunken/70", className)}
      style={{ height }}
    >
      <span className="sr-only">
        {label}: {state.status}
      </span>
    </div>
  );
}

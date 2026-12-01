"use client";

import { useMemo } from "react";

import { usableData, type DatasetState } from "@/lib/hooks/dataset-state";
import { useAstronomy, useTides } from "@/lib/hooks/forecast";

import { buildActivityModel, type ActivityModel } from "./engine";

export interface ActivityAccess {
  /** Null until tide predictions and astronomy are both usable. */
  model: ActivityModel | null;
  /** The dataset keeping the model from existing, for loading, retry and unavailable states. */
  blocker: DatasetState<unknown> | null;
}

/**
 * The shared fishing-activity model for the current place. It uses only the tide and astronomy datasets the
 * page already loads, never weather and never the visitor's tidal-window preference.
 */
export function useActivityModel(timeZone: string): ActivityAccess {
  const tidesState = useTides();
  const astronomyState = useAstronomy();
  const tides = usableData(tidesState);
  const astronomy = usableData(astronomyState);

  const model = useMemo(
    () => (tides && astronomy ? buildActivityModel({ tides, astronomy, timeZone }) : null),
    [tides, astronomy, timeZone],
  );
  const blocker = tides ? (astronomy ? null : astronomyState) : tidesState;
  return { model, blocker };
}

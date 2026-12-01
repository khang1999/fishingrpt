"use client";

import { useEffect, useRef } from "react";

import { daysBetween } from "@/lib/format/time";
import { useReportDate } from "@/lib/forecast/report-date";
import { useAstronomy, useTides, useWater, useWeather } from "@/lib/hooks/forecast";
import type { DatasetState } from "@/lib/hooks/dataset-state";
import type { Spot } from "@/lib/types";

import { locationProperties } from "@/lib/analytics/properties";
import { classifyForecastError } from "@/lib/analytics/properties";
import { forecastSource, shouldEmit, track } from "@/lib/analytics/track";

const DATASET_NAMES = ["tides", "astronomy", "weather", "water"] as const;

function isDisplayed(state: DatasetState<unknown>): boolean {
  return state.status === "available" || state.status === "stale";
}

/** Records a successful location view, and dataset failures or stale fallbacks, once per visit. */
export function ForecastAnalytics({ location }: { location: Spot }) {
  const tides = useTides();
  const astronomy = useAstronomy();
  const weather = useWeather();
  const water = useWater();
  const { date, today } = useReportDate();
  const viewed = useRef(false);
  const failed = useRef(new Set<string>());
  const stale = useRef(new Set<string>());

  useEffect(() => {
    viewed.current = false;
    failed.current = new Set();
    stale.current = new Set();
  }, [location.id]);

  useEffect(() => {
    const datasets = { tides, astronomy, weather, water };
    const entries = DATASET_NAMES.map((name) => [name, datasets[name]] as const);
    const props = locationProperties(location);
    const source = forecastSource();

    if (entries.some(([, state]) => isDisplayed(state)) && !viewed.current) {
      viewed.current = true;
      if (shouldEmit(`location_viewed:${location.id}`)) {
        track("location_viewed", {
          ...props,
          ...(date ? { forecast_date: date } : {}),
          ...(date && today ? { days_ahead: Math.max(0, daysBetween(today, date)) } : {}),
          forecast_source: source,
          is_stale: entries.some(([, state]) => state.status === "stale"),
        });
      }
    }

    for (const [name, state] of entries) {
      if ((state.status === "error" || state.status === "unavailable") && !failed.current.has(name)) {
        failed.current.add(name);
        if (!shouldEmit(`forecast_load_failed:${location.id}:${name}`)) continue;
        track("forecast_load_failed", {
          ...props,
          feature_name: name,
          error_type: classifyForecastError(state),
          forecast_source: source,
          is_stale: false,
        });
      }
      if (state.status === "stale" && !stale.current.has(name)) {
        stale.current.add(name);
        if (!shouldEmit(`forecast_stale_displayed:${location.id}:${name}`)) continue;
        track("forecast_stale_displayed", {
          ...props,
          feature_name: name,
          forecast_source: source,
          is_stale: true,
        });
      }
    }
  }, [tides, astronomy, weather, water, location, date, today]);

  return null;
}

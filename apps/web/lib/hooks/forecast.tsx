"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

import { getForecastClient, type DatasetName, type ForecastClient } from "@/lib/api";
import type { AstronomyData, DatasetResult, TideData, WaterData, WeatherData } from "@/lib/types";

import { toDatasetState, type DatasetState } from "./dataset-state";

type Loader<T> = (client: ForecastClient, spotId: string) => Promise<DatasetResult<T>>;

const LOADERS = {
  tides: (c, id) => c.getTides(id),
  astronomy: (c, id) => c.getAstronomy(id),
  weather: (c, id) => c.getWeather(id),
  water: (c, id) => c.getWater(id),
} satisfies Record<DatasetName, Loader<unknown>>;

function useDataset<T>(spotId: string, load: Loader<T>): DatasetState<T> {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<DatasetState<T>>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    setState({ status: "loading" });
    load(getForecastClient(), spotId).then(
      (result) => {
        if (!cancelled) setState(toDatasetState(result, Date.now()));
      },
      (error: unknown) => {
        if (cancelled) return;
        setState({
          status: "error",
          message: error instanceof Error ? error.message : "This data could not be loaded.",
          retry: () => setAttempt((n) => n + 1),
        });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [spotId, attempt, load]);

  return state;
}

interface ForecastValue {
  spotId: string;
  tides: DatasetState<TideData>;
  astronomy: DatasetState<AstronomyData>;
  weather: DatasetState<WeatherData>;
  water: DatasetState<WaterData>;
}

const ForecastContext = createContext<ForecastValue | null>(null);

/** Starts every dataset request for a spot at once; sections render as each one arrives. */
export function ForecastProvider({ spotId, children }: { spotId: string; children: ReactNode }) {
  const tides = useDataset(spotId, LOADERS.tides);
  const astronomy = useDataset(spotId, LOADERS.astronomy);
  const weather = useDataset(spotId, LOADERS.weather);
  const water = useDataset(spotId, LOADERS.water);
  return (
    <ForecastContext.Provider value={{ spotId, tides, astronomy, weather, water }}>
      {children}
    </ForecastContext.Provider>
  );
}

function useForecast(): ForecastValue {
  const value = useContext(ForecastContext);
  if (!value) throw new Error("Forecast hooks must be used inside ForecastProvider");
  return value;
}

export function useForecastDatasets(): Record<DatasetName, DatasetState<unknown>> {
  const { tides, astronomy, weather, water } = useForecast();
  return { tides, astronomy, weather, water };
}

export const useTides = () => useForecast().tides;
export const useAstronomy = () => useForecast().astronomy;
export const useWeather = () => useForecast().weather;
export const useWater = () => useForecast().water;

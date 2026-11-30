import type {
  AstronomyData,
  DatasetResult,
  TideData,
  WaterData,
  WeatherData,
} from "@/lib/types";

/**
 * Data access for one fishing spot. Each dataset loads independently so a slow
 * or failing provider never blocks the rest of the report.
 *
 * Every dataset covers at least the seven days starting today in the spot's
 * timezone, and may include adjacent hours for context.
 */
export interface ForecastClient {
  getTides(spotId: string): Promise<DatasetResult<TideData>>;
  getAstronomy(spotId: string): Promise<DatasetResult<AstronomyData>>;
  getWeather(spotId: string): Promise<DatasetResult<WeatherData>>;
  getWater(spotId: string): Promise<DatasetResult<WaterData>>;
}

export type DatasetName = "tides" | "astronomy" | "weather" | "water";

export const DATASET_LABELS: Record<DatasetName, string> = {
  tides: "Tide predictions",
  astronomy: "Sun, moon and fishing times",
  weather: "Wind and weather forecast",
  water: "Water conditions",
};

/** A dataset request that failed; the section shows an error with a retry action. */
export class ForecastRequestError extends Error {
  constructor(
    readonly dataset: DatasetName,
    message: string,
    /** The HTTP status, or undefined when the request never got a response. */
    readonly status?: number,
  ) {
    super(message);
    this.name = "ForecastRequestError";
  }
}

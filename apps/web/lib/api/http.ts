import type { AstronomyData, DatasetResult, TideData, WaterData, WeatherData } from "@/lib/types";

import { DATASET_LABELS, ForecastRequestError, type DatasetName, type ForecastClient } from "./client";

/** Client for the Fishing Report API (services/backend). */
export class HttpForecastClient implements ForecastClient {
  private readonly baseUrl: string;

  constructor(baseUrl: string) {
    // API Gateway invoke URLs end with a slash
    this.baseUrl = baseUrl.replace(/\/+$/, "");
  }

  getTides(spotId: string) {
    return this.get<TideData>("tides", spotId);
  }

  getAstronomy(spotId: string) {
    return this.get<AstronomyData>("astronomy", spotId);
  }

  getWeather(spotId: string) {
    return this.get<WeatherData>("weather", spotId);
  }

  getWater(spotId: string) {
    return this.get<WaterData>("water", spotId);
  }

  private async get<T>(dataset: DatasetName, spotId: string): Promise<DatasetResult<T>> {
    const url = `${this.baseUrl}/v1/locations/${encodeURIComponent(spotId)}/${dataset}`;
    let response: Response;
    try {
      response = await fetch(url, { headers: { Accept: "application/json" } });
    } catch {
      throw new ForecastRequestError(dataset, `${DATASET_LABELS[dataset]} could not be reached.`);
    }
    if (!response.ok) {
      throw new ForecastRequestError(dataset, `${DATASET_LABELS[dataset]} could not be loaded (${response.status}).`);
    }
    return (await response.json()) as DatasetResult<T>;
  }
}

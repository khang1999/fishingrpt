import type { AstronomyData, DatasetResult, TideData, WaterData, WeatherData } from "@/lib/types";

import { withRetry, type RetryOptions } from "@/lib/forecast/retry";

import { DATASET_LABELS, ForecastRequestError, type DatasetName, type ForecastClient } from "./client";

/** Client for the Fishing Report API (services/backend). */
export class HttpForecastClient implements ForecastClient {
  private readonly baseUrl: string;
  private readonly retry: RetryOptions;

  /**
   * Requests that fail because the API is briefly overloaded (429, 502, 503, 504) or the
   * network dropped are tried again, spread out with jitter. Anything else fails at once.
   */
  constructor(baseUrl: string, retry: Partial<RetryOptions> = {}) {
    this.retry = { attempts: 3, baseDelayMs: 400, shouldRetry: isTransient, ...retry };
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

  private get<T>(dataset: DatasetName, spotId: string): Promise<DatasetResult<T>> {
    return withRetry(() => this.getOnce<T>(dataset, spotId), this.retry);
  }

  private async getOnce<T>(dataset: DatasetName, spotId: string): Promise<DatasetResult<T>> {
    const url = `${this.baseUrl}/v1/locations/${encodeURIComponent(spotId)}/${dataset}`;
    let response: Response;
    try {
      response = await fetch(url, { headers: { Accept: "application/json" } });
    } catch {
      throw new ForecastRequestError(dataset, `${DATASET_LABELS[dataset]} could not be reached.`);
    }
    if (!response.ok) {
      throw new ForecastRequestError(
        dataset,
        `${DATASET_LABELS[dataset]} could not be loaded (${response.status}).`,
        response.status,
      );
    }
    return (await response.json()) as DatasetResult<T>;
  }
}

const TRANSIENT_STATUSES = new Set([429, 502, 503, 504]);

function isTransient(error: unknown): boolean {
  return error instanceof ForecastRequestError && (error.status === undefined || TRANSIENT_STATUSES.has(error.status));
}

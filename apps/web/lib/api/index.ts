import type { ForecastClient } from "./client";
import { HttpForecastClient } from "./http";
import { MockForecastClient, parseMockParam } from "./mock";

export * from "./client";

let client: ForecastClient | null = null;

/**
 * Uses the demonstration adapter by default. Setting NEXT_PUBLIC_FORECAST_API_URL
 * switches to the HTTP adapter without touching any component.
 */
export function getForecastClient(): ForecastClient {
  if (!client) {
    const apiUrl = process.env.NEXT_PUBLIC_FORECAST_API_URL;
    const param = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("mock");
    client = apiUrl ? new HttpForecastClient(apiUrl) : new MockForecastClient(parseMockParam(param));
  }
  return client;
}

/** True when forecasts come from the demonstration dataset. */
export function isDemonstrationData(): boolean {
  return !process.env.NEXT_PUBLIC_FORECAST_API_URL;
}

import { getForecastClient, isDemonstrationData } from "@/lib/api";
import { HttpForecastClient } from "@/lib/api/http";
import { todayIn } from "@/lib/format/time";
import type { DatasetResult, Spot } from "@/lib/types";

import { createLimiter, withRetry } from "./retry";
import { weekDates, weekRows, type WeekRow } from "./week";

export interface WeekForecast {
  rows: WeekRow[];
  preparedAt: number;
  isDemonstration: boolean;
}

const TIMEOUT_MS = 15_000;
// The static build renders many pages at once and the API has limited concurrency, so
// each build process makes a few requests at a time and retries when one is rejected
const limit = createLimiter(2);
const RETRY = { attempts: 5, baseDelayMs: 500 };

async function settle<T>(name: string, request: () => Promise<DatasetResult<T>>): Promise<T | null> {
  try {
    const result = await limit(() =>
      withRetry(async () => {
        let timer: ReturnType<typeof setTimeout> | undefined;
        const timeout = new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error(`${name} timed out`)), TIMEOUT_MS);
        });
        try {
          return await Promise.race([request(), timeout]);
        } finally {
          clearTimeout(timer);
        }
      }, RETRY),
    );
    return result.status !== "unavailable" ? result.data : null;
  } catch (error) {
    console.warn(`Prerender: ${name} failed after ${RETRY.attempts} attempts:`, String(error));
    return null;
  }
}

/**
 * Fetched while the static site is built, so the dated week is in the HTML. Returns
 * null when neither tides nor astronomy load; the page is still built without it.
 */
export async function loadWeekForecast(spot: Spot, now = Date.now()): Promise<WeekForecast | null> {
  // The build may reach the API at a different address than visitors do: on the first deploy
  // the site's own domain does not point at CloudFront yet
  const prerenderUrl = process.env.PRERENDER_API_URL;
  const client = prerenderUrl && !isDemonstrationData() ? new HttpForecastClient(prerenderUrl) : getForecastClient();
  const [tides, astronomy] = await Promise.all([
    settle(`${spot.id} tides`, () => client.getTides(spot.id)),
    settle(`${spot.id} astronomy`, () => client.getAstronomy(spot.id)),
  ]);
  if (!tides && !astronomy) return null;
  return {
    rows: weekRows(weekDates(todayIn(spot.timezone, now)), spot.timezone, tides, astronomy),
    preparedAt: now,
    isDemonstration: isDemonstrationData(),
  };
}

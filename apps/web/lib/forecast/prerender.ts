import { getForecastClient, isDemonstrationData } from "@/lib/api";
import { todayIn } from "@/lib/format/time";
import type { DatasetResult, Spot } from "@/lib/types";

import { weekDates, weekRows, type WeekRow } from "./week";

export interface WeekForecast {
  rows: WeekRow[];
  preparedAt: number;
  isDemonstration: boolean;
}

const TIMEOUT_MS = 15_000;

async function settle<T>(request: Promise<DatasetResult<T>>): Promise<T | null> {
  const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), TIMEOUT_MS).unref?.());
  try {
    const result = await Promise.race([request, timeout]);
    return result && result.status !== "unavailable" ? result.data : null;
  } catch {
    return null;
  }
}

/**
 * Fetched while the static site is built, so the dated week is in the HTML. Returns
 * null when neither tides nor astronomy load; the page is still built without it.
 */
export async function loadWeekForecast(spot: Spot, now = Date.now()): Promise<WeekForecast | null> {
  const client = getForecastClient();
  const [tides, astronomy] = await Promise.all([
    settle(client.getTides(spot.id)),
    settle(client.getAstronomy(spot.id)),
  ]);
  if (!tides && !astronomy) return null;
  return {
    rows: weekRows(weekDates(todayIn(spot.timezone, now)), spot.timezone, tides, astronomy),
    preparedAt: now,
    isDemonstration: isDemonstrationData(),
  };
}

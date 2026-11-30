import { addDays, daysBetween, isLocalDate, todayIn } from "@/lib/format/time";
import type { LocalDate } from "@/lib/types";

/** The forecast covers today and the following six days. */
export const FORECAST_DAYS = 7;

export interface SelectedDate {
  date: LocalDate;
  today: LocalDate;
  /** 0 for today, up to FORECAST_DAYS - 1. */
  offset: number;
}

/**
 * Resolves the `?date=` URL parameter in the spot's timezone. Missing, malformed
 * or out-of-range dates fall back to today, so old shared links still open.
 */
export function resolveSelectedDate(
  param: string | null,
  timeZone: string,
  now: number = Date.now(),
): SelectedDate {
  const today = todayIn(timeZone, now);
  if (param && isLocalDate(param)) {
    const offset = daysBetween(today, param);
    if (offset >= 0 && offset < FORECAST_DAYS) return { date: param, today, offset };
  }
  return { date: today, today, offset: 0 };
}

/** The URL parameter for a date: omitted for today so the canonical URL stays clean. */
export function dateParam(date: LocalDate, today: LocalDate): string | null {
  return date === today ? null : date;
}

export function forecastWeek(today: LocalDate): LocalDate[] {
  return Array.from({ length: FORECAST_DAYS }, (_, i) => addDays(today, i));
}

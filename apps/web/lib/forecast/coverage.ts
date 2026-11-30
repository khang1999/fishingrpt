import { formatTime, type TimeFormat } from "@/lib/format/time";
import type { DailyWeather } from "@/lib/types";

/** True for the rest-of-day summary, whose highs, lows and maximums cover only the hours still ahead. */
export function isRemainingDay(day: DailyWeather | null | undefined): day is DailyWeather {
  return day?.coverage.kind === "remaining";
}

/** "from 3 PM" for a rest-of-day summary, or null when the summary covers the whole day. */
export function coverageNote(
  day: DailyWeather | null | undefined,
  timeZone: string,
  timeFormat: TimeFormat,
): string | null {
  if (!isRemainingDay(day)) return null;
  return `from ${formatTime(day.coverage.startsAt, timeZone, timeFormat)}`;
}

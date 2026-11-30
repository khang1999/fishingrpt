import { addDays } from "@/lib/format/time";
import type { AstronomyData, DailyAstronomy, LocalDate, SolunarPeriod, TideData, TideEvent } from "@/lib/types";

import { astronomyFor, eventsInRange } from "./day";
import { dayRange } from "./tables";

export interface WeekRow {
  date: LocalDate;
  tides: TideEvent[];
  astronomy: DailyAstronomy | null;
  major: SolunarPeriod[];
  minor: SolunarPeriod[];
}

export function weekDates(today: LocalDate, days = 7): LocalDate[] {
  return Array.from({ length: days }, (_, i) => addDays(today, i));
}

/**
 * One row per day. A fishing period belongs to the day of its moon event, so a
 * period spanning midnight is listed once.
 */
export function weekRows(
  dates: readonly LocalDate[],
  timeZone: string,
  tides: TideData | null,
  astronomy: AstronomyData | null,
): WeekRow[] {
  return dates.map((date) => {
    const range = dayRange(date, timeZone);
    const periods = (astronomy?.solunar ?? []).filter((p) => {
      const at = Date.parse(p.eventTime);
      return at >= range.start && at < range.end;
    });
    return {
      date,
      tides: tides ? eventsInRange(tides.events, range) : [],
      astronomy: astronomy ? astronomyFor(astronomy.days, date) : null,
      major: periods.filter((p) => p.type === "major"),
      minor: periods.filter((p) => p.type === "minor"),
    };
  });
}

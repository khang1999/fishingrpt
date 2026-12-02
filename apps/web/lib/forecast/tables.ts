import { localDayRange } from "@/lib/format/time";
import type {
  AstronomyData,
  CurrentEvent,
  DailyAstronomy,
  DailyWeather,
  HourlyWeather,
  LocalDate,
  SolunarPeriod,
  TideData,
  TideEvent,
  TideEventType,
  WeatherData,
} from "@/lib/types";

import {
  astronomyFor,
  eventsInRange,
  overlapMs,
  periodRange,
  periodsInRange,
  tideSeries,
  type TidalWindow,
  type TimeRange,
} from "./day";

const MINUTE_MS = 60_000;
const ms = (iso: string) => Date.parse(iso);

export function dayRange(date: LocalDate, timeZone: string): TimeRange {
  const [start, end] = localDayRange(date, timeZone);
  return { start, end };
}

/* ── Tide table ────────────────────────────────────────────────────── */

export interface TideRow {
  event: TideEvent;
  /** Length of the rise or fall that ends at this event; null when the previous event is unknown. */
  intervalMinutes: number | null;
  /** Height change over that interval, signed. */
  changeM: number | null;
}

export interface TideDay {
  date: LocalDate;
  rows: TideRow[];
  /** Highest high minus lowest low on the day; null without both. */
  rangeM: number | null;
}

export function tideDays(tides: TideData, dates: readonly LocalDate[], timeZone: string): TideDay[] {
  return dates.map((date) => {
    const events = eventsInRange(tides.events, dayRange(date, timeZone));
    const rows = events.map((event) => {
      const index = tides.events.indexOf(event);
      const prev = index > 0 ? tides.events[index - 1] : null;
      return {
        event,
        intervalMinutes: prev ? Math.round((ms(event.time) - ms(prev.time)) / MINUTE_MS) : null,
        changeM: prev ? event.heightM - prev.heightM : null,
      };
    });
    const highs = events.filter((e) => e.type === "high").map((e) => e.heightM);
    const lows = events.filter((e) => e.type === "low").map((e) => e.heightM);
    return {
      date,
      rows,
      rangeM: highs.length && lows.length ? Math.max(...highs) - Math.min(...lows) : null,
    };
  });
}

/* ── Fishing periods ───────────────────────────────────────────────── */

export interface WindowOverlap {
  type: TideEventType;
  eventTime: number;
  minutes: number;
}

export interface PeriodRow {
  period: SolunarPeriod;
  durationMinutes: number;
  overlaps: WindowOverlap[];
}

export function periodOverlaps(period: SolunarPeriod, windows: readonly TidalWindow[]): WindowOverlap[] {
  const range = periodRange(period);
  return windows.flatMap((w) => {
    const minutes = Math.round(overlapMs(range, w) / MINUTE_MS);
    return minutes > 0 ? [{ type: w.type, eventTime: w.eventTime, minutes }] : [];
  });
}

export function periodRows(
  periods: readonly SolunarPeriod[],
  range: TimeRange,
  windows: readonly TidalWindow[],
): PeriodRow[] {
  return periodsInRange(periods, range).map((period) => ({
    period,
    durationMinutes: Math.round((ms(period.end) - ms(period.start)) / MINUTE_MS),
    overlaps: periodOverlaps(period, windows),
  }));
}

/* ── Weekly planner ────────────────────────────────────────────────── */

export interface PlannerPeriod {
  period: SolunarPeriod;
  overlapsWindow: boolean;
}

export interface PlannerDay {
  date: LocalDate;
  range: TimeRange;
  weather: DailyWeather | null;
  highs: TideEvent[];
  lows: TideEvent[];
  majors: PlannerPeriod[];
  minors: PlannerPeriod[];
  astronomy: DailyAstronomy | null;
  /** [time ms, height m] for the mini tide curve. */
  curve: [number, number][];
}

/** One column per day. Periods are assigned to the day they start on so none is listed twice. */
export function plannerDays(
  dates: readonly LocalDate[],
  timeZone: string,
  data: {
    tides: TideData | null;
    astronomy: AstronomyData | null;
    weather: WeatherData | null;
    windows: readonly TidalWindow[];
  },
): PlannerDay[] {
  return dates.map((date) => {
    const range = dayRange(date, timeZone);
    const events = data.tides ? eventsInRange(data.tides.events, range) : [];
    const periods = (data.astronomy?.solunar ?? [])
      .filter((p) => ms(p.start) >= range.start && ms(p.start) < range.end)
      .map((period) => ({ period, overlapsWindow: periodOverlaps(period, data.windows).length > 0 }));
    return {
      date,
      range,
      weather: data.weather?.daily.find((d) => d.date === date) ?? null,
      highs: events.filter((e) => e.type === "high"),
      lows: events.filter((e) => e.type === "low"),
      majors: periods.filter((p) => p.period.type === "major"),
      minors: periods.filter((p) => p.period.type === "minor"),
      astronomy: data.astronomy ? astronomyFor(data.astronomy.days, date) : null,
      curve: data.tides ? tideSeries(data.tides.curve, range) : [],
    };
  });
}

/* ── Wind and weather ──────────────────────────────────────────────── */

/** The hourly reading to describe as "now" on today, or the daily peak hour on other days. */
export function representativeHour(hours: readonly HourlyWeather[], now: number | null): HourlyWeather | null {
  if (hours.length === 0) return null;
  if (now !== null) {
    const current = hours.find((h) => now >= ms(h.time) && now < ms(h.time) + 60 * MINUTE_MS);
    if (current) return current;
  }
  return hours.reduce((max, h) => ((h.windSpeedMs ?? -1) > (max.windSpeedMs ?? -1) ? h : max));
}

/* ── Water ─────────────────────────────────────────────────────────── */

export interface TemperatureTrend {
  changeC: number;
  hours: number;
  direction: "rising" | "falling" | "steady";
}

/** Change over the recent readings. Within ±0.2 °C counts as steady. */
export function temperatureTrend(recent: readonly { time: string; valueC: number }[]): TemperatureTrend | null {
  if (recent.length < 2) return null;
  const first = recent[0];
  const last = recent[recent.length - 1];
  const changeC = last.valueC - first.valueC;
  const hours = Math.round((ms(last.time) - ms(first.time)) / (60 * MINUTE_MS));
  return {
    changeC,
    hours,
    direction: Math.abs(changeC) <= 0.2 ? "steady" : changeC > 0 ? "rising" : "falling",
  };
}

export function currentEventsInRange(events: readonly CurrentEvent[], range: TimeRange): CurrentEvent[] {
  return events.filter((e) => ms(e.time) >= range.start && ms(e.time) < range.end);
}

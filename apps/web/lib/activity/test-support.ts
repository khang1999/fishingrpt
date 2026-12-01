/**
 * Test scenarios in local clock hours. Tides are regular six-hour ones (low at -3, high at 3, low at 9 ...
 * relative to local midnight), sunrise is 05:30 and sunset 20:20 unless overridden, and the sun, moon and
 * tide data cover the day before and after so edges are never in play unless a test wants them.
 */
import { addDays, localDayRange, startOfLocalDay } from "@/lib/format/time";
import type { AstronomyData, DailyAstronomy, LocalDate, SolunarPeriod, TideEvent } from "@/lib/types";

import { buildActivityModel } from "./engine";

export const H = 3_600_000;
export const TZ = "America/New_York";

export interface ScenarioOptions {
  date?: LocalDate;
  tz?: string;
  /** [start hour, end hour, type] relative to the selected date's local midnight. */
  periods?: [number, number, "major" | "minor"][];
  /** Tide events as [hour, type]; defaults to a regular six-hour semidiurnal tide. */
  tides?: [number, "high" | "low"][] | null;
  /** Sunrise, sunset, first light, last light in hours; null removes the sun for the day. */
  sun?: { sunrise: number; sunset: number; first: number | null; last: number | null } | null;
  astronomy?: boolean;
}

const DEFAULT_SUN = { sunrise: 5.5, sunset: 20.25, first: 4.9167, last: 20.75 };

/** Six-hour tides: low at -3, high at 3, low at 9, high at 15, low at 21, high at 27 ... */
export function regularTides(): [number, "high" | "low"][] {
  const out: [number, "high" | "low"][] = [];
  for (let h = -27, i = 0; h <= 51; h += 6, i++) out.push([h, i % 2 === 0 ? "low" : "high"]);
  return out;
}

export function scenario(o: ScenarioOptions = {}) {
  const date = o.date ?? "2026-06-10";
  const tz = o.tz ?? TZ;
  const midnight = startOfLocalDay(date, tz);
  const at = (h: number) => midnight + Math.round(h * H);
  const iso = (h: number) => new Date(at(h)).toISOString();

  const events: TideEvent[] = (o.tides === undefined ? regularTides() : (o.tides ?? [])).map(([h, type]) => ({
    time: iso(h),
    type,
    heightM: type === "high" ? 1 : 0,
  }));

  const days: DailyAstronomy[] = [-1, 0, 1].map((offset) => {
    const d = addDays(date, offset);
    const base = startOfLocalDay(d, tz);
    const sun = o.sun === undefined ? DEFAULT_SUN : o.sun;
    const when = (h: number | null) =>
      h === null || sun === null ? null : new Date(base + Math.round(h * H)).toISOString();
    return {
      date: d,
      firstLight: when(sun?.first ?? null),
      sunrise: when(sun?.sunrise ?? null),
      sunset: when(sun?.sunset ?? null),
      lastLight: when(sun?.last ?? null),
      moonrise: null,
      moonset: null,
      moonTransit: null,
      moonOppositeTransit: null,
      moonPhaseAngle: 0,
      moonPhase: "new-moon",
      moonIllumination: 0,
    };
  });

  const solunar: SolunarPeriod[] = (o.periods ?? []).map(([a, b, type]) => ({
    type,
    start: iso(a),
    end: iso(b),
    event: type === "major" ? "moon-transit" : "moonrise",
    eventTime: iso((a + b) / 2),
  }));

  const astronomy: AstronomyData | null = o.astronomy === false ? null : { days, solunar };
  const model = buildActivityModel({ tides: o.tides === null ? null : { events }, astronomy, timeZone: tz });
  const [start, end] = localDayRange(date, tz);
  return { model, at, range: { start, end }, tz, date };
}


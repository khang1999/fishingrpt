import { describe, expect, it } from "vitest";

import { localDayRange } from "@/lib/format/time";
import type { AstronomyData, HourlyWeather, SolunarPeriod, TideData } from "@/lib/types";

import { tidalWindows } from "./day";
import {
  dayRange,
  periodOverlaps,
  periodRows,
  plannerDays,
  representativeHour,
  temperatureTrend,
  tideDays,
} from "./tables";

const TZ = "America/New_York";
const [start] = localDayRange("2026-11-30", TZ);
const at = (h: number, m = 0) => new Date(start + (h * 60 + m) * 60_000).toISOString();

const tides: TideData = {
  datum: "MLLW",
  curve: { start: at(-12), intervalMinutes: 60, heightsM: Array.from({ length: 80 }, () => 0.5) },
  events: [
    { time: at(-4), type: "low", heightM: 0.1 },
    { time: at(2, 20), type: "high", heightM: 0.95 },
    { time: at(8, 27), type: "low", heightM: 0.06 },
    { time: at(14, 44), type: "high", heightM: 1.01 },
    { time: at(21, 7), type: "low", heightM: 0.0 },
    { time: at(27), type: "high", heightM: 0.98 },
  ],
};

const period = (type: "major" | "minor", h0: number, h1: number): SolunarPeriod => ({
  type,
  start: at(h0),
  end: at(h1),
  event: type === "major" ? "moon-transit" : "moonrise",
  eventTime: at((h0 + h1) / 2),
});

describe("tide days", () => {
  it("links each event to the previous one, including across midnight", () => {
    const [day] = tideDays(tides, ["2026-11-30"], TZ);
    expect(day.rows).toHaveLength(4);
    expect(day.rows[0].intervalMinutes).toBe(6 * 60 + 20);
    expect(day.rows[0].changeM).toBeCloseTo(0.85);
    expect(day.rows[1].changeM).toBeCloseTo(-0.89);
    expect(day.rangeM).toBeCloseTo(1.01);
  });

  it("has no range on a day without events", () => {
    const [, next] = tideDays(tides, ["2026-11-30", "2026-12-05"], TZ);
    expect(next.rows).toEqual([]);
    expect(next.rangeM).toBeNull();
  });
});

describe("fishing period rows", () => {
  const windows = tidalWindows(tides.events, 2);

  it("reports overlap with each tidal window it touches", () => {
    const overlaps = periodOverlaps(period("major", 13, 15), windows);
    expect(overlaps).toEqual([{ type: "high", eventTime: Date.parse(at(14, 44)), minutes: 120 }]);
  });

  it("reports no overlap when a period sits between windows", () => {
    expect(periodOverlaps(period("minor", 17, 18), windows)).toEqual([]);
  });

  it("lists periods that intersect the day with their duration", () => {
    const rows = periodRows(
      [period("minor", -2, -1), period("major", 4, 6), period("minor", 23, 25)],
      dayRange("2026-11-30", TZ),
      windows,
    );
    expect(rows.map((r) => r.durationMinutes)).toEqual([120, 120]);
  });
});

describe("planner days", () => {
  const astronomy: AstronomyData = {
    days: [],
    solunar: [period("major", 4, 6), period("minor", 17, 18), period("major", 30, 32)],
  };

  it("assigns a period to the day it starts on only", () => {
    const [d0, d1] = plannerDays(["2026-11-30", "2026-12-01"], TZ, {
      tides,
      astronomy,
      weather: null,
      windows: tidalWindows(tides.events, 2),
    });
    expect(d0.majors).toHaveLength(1);
    expect(d0.minors).toHaveLength(1);
    expect(d1.minors).toHaveLength(0);
    expect(d1.majors).toHaveLength(1);
    expect(d0.highs.map((e) => e.time)).toEqual([at(2, 20), at(14, 44)]);
    expect(d0.weather).toBeNull();
  });

  it("marks periods that overlap a tidal window", () => {
    const [d0] = plannerDays(["2026-11-30"], TZ, {
      tides,
      astronomy,
      weather: null,
      windows: tidalWindows(tides.events, 2),
    });
    expect(d0.majors[0].overlapsWindow).toBe(true);
    expect(d0.minors[0].overlapsWindow).toBe(false);
  });
});

describe("representative hour", () => {
  const hour = (h: number, speed: number): HourlyWeather => ({
    time: at(h),
    basis: "forecast",
    condition: "clear",
    temperatureC: 10,
    feelsLikeC: null,
    precipProbability: 0,
    cloudCover: null,
    humidity: null,
    pressureHpa: null,
    windSpeedMs: speed,
    windGustMs: null,
    windFromDeg: 0,
  });
  const hours = [hour(0, 3), hour(1, 7), hour(2, 5)];

  it("uses the current hour when now falls in the day", () => {
    expect(representativeHour(hours, Date.parse(at(2, 30)))?.time).toBe(at(2));
  });

  it("uses the windiest hour otherwise", () => {
    expect(representativeHour(hours, null)?.time).toBe(at(1));
    expect(representativeHour([], null)).toBeNull();
  });
});

describe("water temperature trend", () => {
  it("is steady within 0.2 °C", () => {
    expect(
      temperatureTrend([
        { time: at(0), valueC: 12.9 },
        { time: at(24), valueC: 12.8 },
      ])?.direction,
    ).toBe("steady");
  });

  it("reports the change and the span in hours", () => {
    expect(
      temperatureTrend([
        { time: at(0), valueC: 12.9 },
        { time: at(24), valueC: 12.4 },
      ]),
    ).toMatchObject({
      direction: "falling",
      hours: 24,
    });
    expect(temperatureTrend([{ time: at(0), valueC: 12 }])).toBeNull();
  });
});

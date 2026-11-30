import { describe, expect, it } from "vitest";

import { localDayRange } from "@/lib/format/time";
import type { AstronomyData, TideData, WeatherData } from "@/lib/types";

import { periodCell, tideCells, weatherCells, type SummaryContext } from "./summary";

const TZ = "America/New_York";
const [start, end] = localDayRange("2026-11-30", TZ);
const at = (h: number, m = 0) => new Date(start + (h * 60 + m) * 60_000).toISOString();

const ctx: SummaryContext = {
  timeZone: TZ,
  date: "2026-11-30",
  range: { start, end },
  isToday: true,
  now: Date.parse(at(10)),
  timeFormat: "12h",
  heightUnit: "ft",
  windUnit: "kn",
  temperatureUnit: "F",
};

const tides: TideData = {
  datum: "MLLW",
  curve: { start: at(0), intervalMinutes: 60, heightsM: Array.from({ length: 49 }, (_, i) => (i % 12) / 10) },
  events: [
    { time: at(2, 20), type: "high", heightM: 0.95 },
    { time: at(8, 27), type: "low", heightM: 0.06 },
    { time: at(14, 44), type: "high", heightM: 1.01 },
    { time: at(21, 7), type: "low", heightM: 0.0 },
    { time: at(27, 0), type: "high", heightM: 0.98 },
  ],
};

describe("tide cells", () => {
  it("shows the next events relative to now on today", () => {
    const [high, low, trend] = tideCells(tides, ctx);
    expect(high).toMatchObject({ label: "Next high tide", value: "2:44 PM", detail: "3.3 ft · in 4 h 44 min" });
    expect(low).toMatchObject({ value: "9:07 PM" });
    expect(trend).toMatchObject({ label: "Tide now", value: "Rising" });
  });

  it("prefixes the weekday when the next event is tomorrow", () => {
    const [high] = tideCells(tides, { ...ctx, now: Date.parse(at(22)) });
    expect(high.value).toBe("Tue 3:00 AM");
  });

  it("summarizes the whole day for other dates", () => {
    const [high, low, range] = tideCells(tides, { ...ctx, isToday: false });
    expect(high).toMatchObject({ label: "High tides", value: "2:20 AM, 2:44 PM", detail: "3.1 ft, 3.3 ft" });
    expect(low.value).toBe("8:27 AM, 9:07 PM");
    expect(range).toMatchObject({ label: "Tidal range", value: "3.3 ft", detail: "0.0 ft to 3.3 ft" });
  });
});

describe("period cell", () => {
  const astronomy: AstronomyData = {
    days: [],
    solunar: [
      { type: "major", start: at(4, 26), end: at(6, 26), event: "moon-transit", eventTime: at(5, 26) },
      { type: "minor", start: at(11, 39), end: at(12, 39), event: "moonset", eventTime: at(12, 9) },
      { type: "major", start: at(16, 50), end: at(18, 50), event: "moon-opposite-transit", eventTime: at(17, 50) },
    ],
  };

  it("shows the next major period with a compact range", () => {
    expect(periodCell(astronomy, ctx)).toMatchObject({
      label: "Next major period",
      value: "4:50–6:50 PM",
      detail: "Starts in 6 h 50 min",
    });
  });

  it("marks a period in progress", () => {
    expect(periodCell(astronomy, { ...ctx, now: Date.parse(at(17)) })).toMatchObject({
      label: "Major period now",
      detail: "Ends in 1 h 50 min",
    });
  });

  it("lists the day's majors for other dates", () => {
    expect(periodCell(astronomy, { ...ctx, isToday: false })).toMatchObject({
      value: "4:26–6:26 AM",
      detail: "and 4:50–6:50 PM",
    });
  });
});

describe("weather cells", () => {
  const weather: WeatherData = {
    hourly: [
      {
        time: at(10),
        condition: "mostly-clear",
        temperatureC: 9,
        feelsLikeC: 7,
        precipProbability: 0.15,
        cloudCover: 0.3,
        humidity: 0.6,
        pressureHpa: 1016,
        windSpeedMs: 6.17,
        windGustMs: 9.26,
        windFromDeg: 315,
      },
    ],
    daily: [
      {
        date: "2026-11-30",
        coverage: { kind: "full", hours: 24, startsAt: "2026-11-30T05:00:00Z", endsAt: "2026-12-01T05:00:00Z" },
        condition: "rain",
        highC: 11,
        lowC: 5,
        precipProbabilityMax: 0.8,
        windSpeedMaxMs: 8.2,
        windGustMaxMs: 12.3,
        prevailingWindFromDeg: 225,
      },
    ],
  };

  it("uses the current hour on today", () => {
    const [wind, wx] = weatherCells(weather, ctx);
    expect(wind).toMatchObject({ value: "12 kn NW", detail: "Gusts 18 kn" });
    expect(wx).toMatchObject({ value: "48°F", detail: "Mostly clear · precip 15%", condition: "mostly-clear" });
  });

  it("uses the daily summary for other dates", () => {
    const [wind, wx] = weatherCells(weather, { ...ctx, isToday: false });
    expect(wind).toMatchObject({ label: "Peak wind", value: "16 kn SW", detail: "Gusts 24 kn" });
    expect(wx).toMatchObject({ value: "52°F / 41°F", detail: "Rain · precip 80%" });
  });
});

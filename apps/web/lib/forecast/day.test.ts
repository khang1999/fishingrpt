import { describe, expect, it } from "vitest";

import type { DailyAstronomy, SolunarPeriod, TideCurve, TideEvent } from "@/lib/types";

import {
  currentOrNextPeriod,
  eventsInRange,
  lightRegions,
  nextTideEvent,
  periodsInRange,
  tideHeightAt,
  tideSeries,
  tideTrendAt,
  tidalWindows,
  windowOverlapMinutes,
} from "./day";

const H = 3_600_000;
const T0 = Date.parse("2026-11-30T05:00:00Z");
const iso = (hours: number) => new Date(T0 + hours * H).toISOString();

const curve: TideCurve = { start: iso(0), intervalMinutes: 60, heightsM: [0, 1, 2, 1, 0] };
const events: TideEvent[] = [
  { time: iso(2), type: "high", heightM: 2 },
  { time: iso(8), type: "low", heightM: 0 },
  { time: iso(14), type: "high", heightM: 2.1 },
];

describe("tides", () => {
  it("slices the curve with one sample of padding", () => {
    expect(tideSeries(curve, { start: T0 + 1.5 * H, end: T0 + 2.5 * H })).toEqual([
      [T0 + H, 1],
      [T0 + 2 * H, 2],
      [T0 + 3 * H, 1],
    ]);
  });

  it("interpolates heights and returns null outside the curve", () => {
    expect(tideHeightAt(curve, T0 + 1.5 * H)).toBeCloseTo(1.5);
    expect(tideHeightAt(curve, T0 - H)).toBeNull();
    expect(tideHeightAt(curve, T0 + 5 * H)).toBeNull();
  });

  it("derives the trend from the last event", () => {
    expect(tideTrendAt(events, T0 + H)).toBeNull();
    expect(tideTrendAt(events, T0 + 3 * H)).toBe("falling");
    expect(tideTrendAt(events, T0 + 9 * H)).toBe("rising");
  });

  it("finds the next event of a type", () => {
    expect(nextTideEvent(events, T0 + 3 * H, "high")?.time).toBe(iso(14));
    expect(nextTideEvent(events, T0 + 15 * H, "high")).toBeNull();
  });

  it("filters events to a range", () => {
    expect(eventsInRange(events, { start: T0, end: T0 + 8 * H })).toHaveLength(1);
  });
});

describe("tidal windows and solunar overlap", () => {
  const windows = tidalWindows(events, 2);

  it("builds ±hours windows around each event", () => {
    expect(windows[0]).toMatchObject({ type: "high", start: T0, end: T0 + 4 * H });
  });

  it("measures overlap without double counting", () => {
    expect(windowOverlapMinutes({ start: T0 + 3 * H, end: T0 + 5 * H }, windows)).toBe(60);
    expect(windowOverlapMinutes({ start: T0 + 4 * H, end: T0 + 6 * H }, windows)).toBe(0);
    const overlapping = tidalWindows(
      [
        { time: iso(2), type: "high", heightM: 1 },
        { time: iso(3), type: "low", heightM: 0.9 },
      ],
      2,
    );
    expect(windowOverlapMinutes({ start: T0, end: T0 + 6 * H }, overlapping)).toBe(300);
  });
});

describe("solunar periods", () => {
  const periods: SolunarPeriod[] = [
    { type: "minor", start: iso(-0.5), end: iso(0.5), event: "moonrise", eventTime: iso(0) },
    { type: "major", start: iso(5), end: iso(7), event: "moon-transit", eventTime: iso(6) },
    { type: "major", start: iso(17), end: iso(19), event: "moon-opposite-transit", eventTime: iso(18) },
  ];

  it("includes periods that cross the range boundary", () => {
    expect(periodsInRange(periods, { start: T0, end: T0 + 24 * H })).toHaveLength(3);
  });

  it("returns the period in progress, then the next one", () => {
    expect(currentOrNextPeriod(periods, T0 + 6 * H, "major")?.eventTime).toBe(iso(6));
    expect(currentOrNextPeriod(periods, T0 + 8 * H, "major")?.eventTime).toBe(iso(18));
    expect(currentOrNextPeriod(periods, T0 + 20 * H, "major")).toBeNull();
  });
});

describe("lightRegions", () => {
  const day = (sun: Partial<DailyAstronomy>): DailyAstronomy => ({
    date: "2026-11-30",
    firstLight: iso(6.5),
    sunrise: iso(7),
    sunset: iso(16.75),
    lastLight: iso(17.25),
    moonrise: null,
    moonset: null,
    moonTransit: null,
    moonOppositeTransit: null,
    moonPhaseAngle: 0,
    moonPhase: "new-moon",
    moonIllumination: 0,
    ...sun,
  });
  const range = { start: T0, end: T0 + 24 * H };

  it("shades night before first light and after last light, and twilight around sunrise and sunset", () => {
    expect(lightRegions(day({}), range)).toEqual([
      { start: T0, end: T0 + 6.5 * H, kind: "night" },
      { start: T0 + 6.5 * H, end: T0 + 7 * H, kind: "twilight" },
      { start: T0 + 16.75 * H, end: T0 + 17.25 * H, kind: "twilight" },
      { start: T0 + 17.25 * H, end: T0 + 24 * H, kind: "night" },
    ]);
  });

  it("clips to the range and skips days without a sunrise or sunset", () => {
    const morning = { start: T0 + 6 * H, end: T0 + 12 * H };
    expect(lightRegions(day({}), morning).map((r) => r.kind)).toEqual(["night", "twilight"]);
    expect(lightRegions(day({ sunrise: null }), range)).toEqual([]);
    expect(lightRegions(null, range)).toEqual([]);
  });
});

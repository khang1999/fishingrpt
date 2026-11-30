import { describe, expect, it } from "vitest";

import type { AstronomyData, SolunarPeriod, TideData } from "@/lib/types";

import { weekDates, weekRows } from "./week";

const TZ = "America/New_York";

const period = (type: SolunarPeriod["type"], eventTime: string): SolunarPeriod => ({
  type,
  start: eventTime,
  end: eventTime,
  event: "moon-transit",
  eventTime,
});

describe("weekRows", () => {
  it("assigns tides and fishing periods to local days", () => {
    const tides = {
      datum: "MLLW",
      curve: { start: "2026-11-30T05:00:00Z", intervalMinutes: 60, heightsM: [] },
      events: [
        { time: "2026-11-30T09:00:00Z", type: "high", heightM: 1 },
        // 11:30 PM local on Nov 30
        { time: "2026-12-01T04:30:00Z", type: "low", heightM: 0.1 },
        { time: "2026-12-01T15:00:00Z", type: "high", heightM: 0.9 },
      ],
    } satisfies TideData;
    const astronomy = {
      days: [],
      solunar: [period("major", "2026-11-30T23:00:00Z"), period("minor", "2026-12-01T06:00:00Z")],
    } satisfies AstronomyData;

    const [first, second] = weekRows(weekDates("2026-11-30", 2), TZ, tides, astronomy);
    expect(first.tides.map((e) => e.type)).toEqual(["high", "low"]);
    expect(first.major).toHaveLength(1);
    expect(first.minor).toHaveLength(0);
    expect(second.tides).toHaveLength(1);
    expect(second.minor).toHaveLength(1);
    expect(second.astronomy).toBeNull();
  });

  it("returns empty rows without data", () => {
    const rows = weekRows(weekDates("2026-11-30"), TZ, null, null);
    expect(rows).toHaveLength(7);
    expect(rows[6].date).toBe("2026-12-06");
    expect(rows.every((r) => r.tides.length === 0 && r.major.length === 0)).toBe(true);
  });
});

import { describe, expect, it } from "vitest";

import type { DailyWeather } from "@/lib/types";

import { coverageNote, isRemainingDay } from "./coverage";

const day = (kind: "full" | "remaining", startsAt: string): DailyWeather => ({
  date: "2026-11-30",
  coverage: { kind, hours: kind === "full" ? 24 : 9, startsAt, endsAt: "2026-12-01T05:00:00Z", observedHours: 0 },
  basis: "forecast",
  condition: "clear",
  highC: 14,
  lowC: 2,
  precipProbabilityMax: 0.1,
  windSpeedMaxMs: 7,
  windGustMaxMs: null,
  prevailingWindFromDeg: 90,
});

describe("coverageNote", () => {
  it("names the first hour of a rest-of-day summary in the location's time zone", () => {
    const remaining = day("remaining", "2026-11-30T20:00:00Z");
    expect(isRemainingDay(remaining)).toBe(true);
    expect(coverageNote(remaining, "America/New_York", "12h")).toBe("from 3:00 PM");
    expect(coverageNote(remaining, "America/New_York", "24h")).toBe("from 15:00");
    expect(coverageNote(remaining, "America/Los_Angeles", "12h")).toBe("from 12:00 PM");
  });

  it("says nothing about a full day or a missing one", () => {
    expect(coverageNote(day("full", "2026-11-30T05:00:00Z"), "America/New_York", "12h")).toBeNull();
    expect(coverageNote(null, "America/New_York", "12h")).toBeNull();
    expect(isRemainingDay(undefined)).toBe(false);
  });
});

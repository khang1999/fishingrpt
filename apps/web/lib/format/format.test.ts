import { describe, expect, it } from "vitest";

import { compassPoint, meanDirection } from "./direction";
import {
  addDays,
  daysBetween,
  formatDuration,
  formatLocalDateLabel,
  formatTime,
  formatTimeZoneName,
  isLocalDate,
  localDateOf,
  localDayRange,
  startOfLocalDay,
} from "./time";
import {
  formatHeight,
  formatTemperature,
  formatWind,
  formatPercent,
} from "./units";

const NY = "America/New_York";
const LA = "America/Los_Angeles";

describe("time in the location timezone", () => {
  it("formats in the location timezone regardless of the browser", () => {
    const t = "2026-11-30T11:57:00Z";
    expect(formatTime(t, NY, "12h")).toBe("6:57 AM");
    expect(formatTime(t, NY, "24h")).toBe("06:57");
    expect(formatTime(t, LA, "12h")).toBe("3:57 AM");
    expect(formatTime("2026-11-30T17:05:00Z", NY, "24h")).toBe("12:05");
  });

  it("assigns instants to the local calendar day", () => {
    expect(localDateOf("2026-12-01T03:30:00Z", NY)).toBe("2026-11-30");
    expect(localDateOf("2026-12-01T05:30:00Z", NY)).toBe("2026-12-01");
  });

  it("finds local midnight across DST changes", () => {
    expect(new Date(startOfLocalDay("2026-11-30", NY)).toISOString()).toBe("2026-11-30T05:00:00.000Z");
    expect(new Date(startOfLocalDay("2026-07-04", NY)).toISOString()).toBe("2026-07-04T04:00:00.000Z");
    const [springStart, springEnd] = localDayRange("2026-03-08", NY);
    expect((springEnd - springStart) / 3_600_000).toBe(23);
    const [fallStart, fallEnd] = localDayRange("2026-11-01", NY);
    expect((fallEnd - fallStart) / 3_600_000).toBe(25);
  });

  it("does calendar arithmetic", () => {
    expect(addDays("2026-11-30", 1)).toBe("2026-12-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(daysBetween("2026-11-25", "2026-12-02")).toBe(7);
  });

  it("validates date strings", () => {
    expect(isLocalDate("2026-11-30")).toBe(true);
    expect(isLocalDate("2026-02-30")).toBe(false);
    expect(isLocalDate("11/30/2026")).toBe(false);
  });

  it("labels dates and zones", () => {
    expect(formatLocalDateLabel("2026-11-30")).toBe("Mon, Nov 30");
    expect(formatLocalDateLabel("2026-11-30", "long")).toBe("Monday, November 30, 2026");
    expect(formatTimeZoneName(NY, "2026-11-30T12:00:00Z")).toBe("EST");
    expect(formatTimeZoneName(NY, "2026-07-04T12:00:00Z")).toBe("EDT");
  });

  it("formats durations", () => {
    expect(formatDuration(45)).toBe("45 min");
    expect(formatDuration(120)).toBe("2 h");
    expect(formatDuration(90)).toBe("1 h 30 min");
  });
});

describe("units", () => {
  it("converts and labels wind", () => {
    expect(formatWind(5.144, "kn")).toBe("10 kn");
    expect(formatWind(5.144, "mph")).toBe("12 mph");
    expect(formatWind(5.144, "kmh")).toBe("19 km/h");
    expect(formatWind(5.144, "ms")).toBe("5.1 m/s");
  });

  it("converts heights with a typographic minus and no negative zero", () => {
    expect(formatHeight(1.2802, "ft")).toBe("4.2 ft");
    expect(formatHeight(-0.1, "ft")).toBe("\u22120.3 ft");
    expect(formatHeight(-0.01, "ft")).toBe("0.0 ft");
    expect(formatHeight(1.28, "m")).toBe("1.3 m");
  });

  it("converts temperatures", () => {
    expect(formatTemperature(20, "F")).toBe("68°F");
    expect(formatTemperature(20, "C")).toBe("20°C");
    expect(formatTemperature(-18.1, "F")).toBe("\u22121°F");
    expect(formatTemperature(-0.2, "C")).toBe("0°C");
  });

  it("formats fractions as percentages", () => {
    expect(formatPercent(0.4)).toBe("40%");
  });
});

describe("directions", () => {
  it("maps degrees to 16 compass points", () => {
    expect(compassPoint(0)).toBe("N");
    expect(compassPoint(359)).toBe("N");
    expect(compassPoint(22.5)).toBe("NNE");
    expect(compassPoint(225)).toBe("SW");
    expect(compassPoint(-90)).toBe("W");
  });

  it("averages directions on the circle", () => {
    expect(meanDirection([350, 10])).toBeCloseTo(0, 6);
    expect(meanDirection([80, 100])).toBeCloseTo(90, 6);
    expect(meanDirection([0, 90], [3, 1])).toBeCloseTo(18.43, 1);
  });
});

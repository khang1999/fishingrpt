import { describe, expect, it } from "vitest";

import { localDayRange } from "@/lib/format/time";
import type { TideData, WeatherData } from "@/lib/types";

import { scenario } from "@/lib/activity/test-support";

import {
  bestTimesCell,
  outlookCell,
  tideCells,
  tideOverviewCells,
  weatherCells,
  type SummaryContext,
} from "./summary";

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
  it("lists the day's high and low tides with heights", () => {
    const [high, low] = tideCells(tides, ctx);
    expect(high).toMatchObject({ label: "High tides", value: "2:20 AM, 2:44 PM", detail: "3.1 ft, 3.3 ft" });
    expect(low).toMatchObject({ label: "Low tides", value: "8:27 AM, 9:07 PM" });
  });

  it("is the same on other dates, and no longer carries tidal range or tide now", () => {
    const cells = tideCells(tides, { ...ctx, isToday: false });
    expect(cells.map((c) => c.id)).toEqual(["high", "low"]);
    expect(cells[0].value).toBe("2:20 AM, 2:44 PM");
  });

  it("says when a tide does not occur that day", () => {
    const [high] = tideCells({ ...tides, events: tides.events.filter((e) => e.type === "low") }, ctx);
    expect(high).toMatchObject({ value: "—", detail: "No high tide this day" });
  });
});

describe("tide overview cells", () => {
  it("opens today with the height now and the next high and low", () => {
    const cells = tideOverviewCells(tides, ctx);
    expect(cells.map((c) => c.id)).toEqual(["tide-now", "next-high", "next-low"]);
    expect(cells[0]).toMatchObject({ label: "Predicted tide now", trend: "rising", detail: "Rising" });
    // 10:00 is after the 8:27 AM low, so the tide is rising toward the 2:44 PM high
    expect(cells[1]).toMatchObject({ label: "Next high", value: "2:44 PM", detail: "3.3 ft" });
    expect(cells[2]).toMatchObject({ label: "Next low", value: "9:07 PM" });
  });

  it("flags a next tide that falls tomorrow", () => {
    const [, high] = tideOverviewCells(tides, { ...ctx, now: Date.parse(at(15)) });
    expect(high).toMatchObject({ value: "3:00 AM", detail: "3.2 ft · tomorrow" });
  });

  it("shows the day's range and every high and low on other dates", () => {
    const cells = tideOverviewCells(tides, { ...ctx, isToday: false });
    expect(cells.map((c) => c.id)).toEqual(["tide-now", "high", "low"]);
    expect(cells[0]).toMatchObject({ label: "Tidal range", value: "3.3 ft", detail: "0.0 ft to 3.3 ft" });
  });
});

describe("fishing activity cells", () => {
  // A local June day: dawn 4:30 to 6:30, a tide moving 4 to 8 and a major period 4:30 to 6:30 hold three factors for two hours.
  const s = scenario({ periods: [[4.5, 6.5, "major"]] });
  const day: SummaryContext = {
    ...ctx,
    timeZone: s.tz,
    date: s.date,
    range: s.range,
    isToday: false,
    now: s.at(10),
  };

  it("rates the whole day as a fish count, leaving the best times to their own cell", () => {
    expect(outlookCell(s.model, day)).toMatchObject({
      label: "Fishing outlook",
      value: "Peak activity",
      detail: "4/4 for the day",
      title: expect.stringContaining("4:30–6:30 AM"),
      note: null,
      rating: { level: 4, missing: [] },
    });
  });

  it("adds how the rating stands this hour on today", () => {
    const today = { ...day, isToday: true, now: s.at(5.5) };
    expect(outlookCell(s.model, today)).toMatchObject({
      label: "Today's fishing outlook",
      value: "Peak activity",
      detail: "4/4 for the day",
      note: "Now: 4/4 Peak",
      rating: { level: 4 },
    });
    // Slack tide at 15:00 with nothing else going on
    expect(outlookCell(s.model, { ...today, now: s.at(15.2) })).toMatchObject({ note: "Now: 1/4 Low" });
  });

  it("keeps the day's rating after the last window has passed", () => {
    expect(outlookCell(s.model, { ...day, isToday: true, now: s.at(21) })).toMatchObject({
      detail: "4/4 for the day",
      title: expect.stringContaining("None left today"),
    });
  });

  it("is unavailable rather than Low when tide predictions are missing", () => {
    const none = scenario({ tides: null });
    const cell = outlookCell(none.model, { ...day, range: none.range });
    expect(cell).toMatchObject({
      value: "Unavailable",
      detail: "Unavailable: needs tide predictions",
      rating: { level: null, missing: ["tides"] },
    });
  });

  it("lists primary windows with secondary windows noted", () => {
    expect(bestTimesCell(s.model, day)).toMatchObject({
      label: "Best fishing windows",
      value: "4:30–6:30 AM",
      detail: "also 7:15–8:00 PM",
      note: "Moving tide, dawn light, major solunar period",
    });
  });

  it("calls out the Peak part of a window that is mostly High", () => {
    const wide = scenario({ periods: [[5, 6, "major"]] });
    expect(bestTimesCell(wide.model, { ...day, range: wide.range })).toMatchObject({
      value: "4:30–6:30 AM",
      detail: "Peak 5:00–6:00 AM · also 7:15–8:00 PM",
    });
  });

  it("lists only windows still ahead on today", () => {
    expect(bestTimesCell(s.model, { ...day, isToday: true, now: s.at(7) })).toMatchObject({
      value: "7:15–8:00 PM",
      detail: null,
    });
    expect(bestTimesCell(s.model, { ...day, isToday: true, now: s.at(21) })).toMatchObject({
      value: "None left today",
    });
  });

  it("says so when nothing is rated High", () => {
    const quiet = scenario({ sun: { sunrise: 3, sunset: 21, first: null, last: null } });
    expect(bestTimesCell(quiet.model, { ...day, range: quiet.range })).toMatchObject({
      value: "None",
      detail: "Nothing rated High or Peak",
    });
  });

  it("is unavailable when the data needed is missing", () => {
    const none = scenario({ tides: null });
    expect(bestTimesCell(none.model, { ...day, range: none.range })).toMatchObject({
      value: "Unavailable",
      detail: "Unavailable: needs tide predictions",
    });
  });
});

describe("weather cells", () => {
  const weather: WeatherData = {
    hourly: [
      {
        time: at(10),
        basis: "forecast",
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
        coverage: {
          kind: "full",
          hours: 24,
          startsAt: "2026-11-30T05:00:00Z",
          endsAt: "2026-12-01T05:00:00Z",
          observedHours: 0,
        },
        basis: "forecast",
        condition: "rain",
        highC: 11,
        lowC: 5,
        precipProbabilityMax: 0.8,
        windSpeedMaxMs: 8.2,
        windGustMaxMs: 12.3,
        prevailingWindFromDeg: 225,
      },
    ],
    observations: { status: "unavailable", source: null, fetchedAt: null, latestReportAt: null, reason: "none" },
  };

  it("shows the day's peak wind and the current weather on today", () => {
    const [wind, wx] = weatherCells(weather, ctx);
    expect(wind).toMatchObject({ label: "Peak wind", value: "16 kn SW", detail: "Gusts 24 kn" });
    expect(wx).toMatchObject({ value: "48°F", detail: "Mostly clear · precip 15%", condition: "mostly-clear" });
  });

  it("uses the daily summary for other dates", () => {
    const [wind, wx] = weatherCells(weather, { ...ctx, isToday: false });
    expect(wind).toMatchObject({ label: "Peak wind", value: "16 kn SW", detail: "Gusts 24 kn" });
    expect(wx).toMatchObject({ value: "52°F / 41°F", detail: "Rain · precip 80%" });
  });

  it("labels a rest-of-day summary, and a missing gust shows nothing rather than zero", () => {
    const day = weather.daily[0];
    const remaining: WeatherData = {
      ...weather,
      daily: [{ ...day, coverage: { ...day.coverage, kind: "remaining" }, windGustMaxMs: null }],
    };
    expect(weatherCells(remaining, ctx)[0]).toMatchObject({ detail: "Rest of today" });
  });

  it("keeps observed and forecast peak wind apart on a combined day", () => {
    const day = weather.daily[0];
    const slice = (windSpeedMaxMs: number) => ({
      hours: 12,
      highC: 10,
      lowC: 6,
      windSpeedMaxMs,
      windGustMaxMs: null,
    });
    const combined: WeatherData = {
      ...weather,
      daily: [{ ...day, basis: "combined", observed: slice(5.66), forecast: slice(8.2) }],
    };
    expect(weatherCells(combined, ctx)[0]).toMatchObject({
      value: "16 kn SW",
      detail: "Observed 11\u00a0kn · forecast 16\u00a0kn",
    });
  });

  it("shows dashes for an observed hour that lacks values, not zeros", () => {
    const observed: WeatherData = {
      ...weather,
      hourly: [
        {
          ...weather.hourly[0],
          basis: "observed",
          condition: null,
          precipProbability: null,
          temperatureC: null,
          windGustMs: null,
        },
      ],
    };
    expect(weatherCells(observed, ctx)[1]).toMatchObject({ value: "—", detail: null });
  });
});

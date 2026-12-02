import { describe, expect, it } from "vitest";

import { localDayRange } from "@/lib/format/time";
import type { TideData, WeatherData } from "@/lib/types";

import { scenario } from "@/lib/activity/test-support";

import {
  bestTimesCell,
  conditionsNowCell,
  dayRangeCell,
  nextWindowCell,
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
      title: "4/4 Peak for the day",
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
      detail: "Peak activity (4/4) · also 7:15–8:00 PM",
      note: "Moving tide, dawn light, major solunar period",
    });
  });

  it("says High when a window has no Peak in it, so it is not read as Peak", () => {
    const plain = scenario();
    expect(bestTimesCell(plain.model, { ...day, range: plain.range }).detail).toMatch(/^High activity \(3\/4\)/);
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
      detail: "High activity (3/4)",
    });
    // Nothing is left tonight, so the next window is named instead of ending at "none"
    expect(bestTimesCell(s.model, { ...day, isToday: true, now: s.at(21) })).toMatchObject({
      id: "best-times",
      value: "Tomorrow 4:30–6:30 AM",
    });
  });

  it("does not name a next window when the data to find one is missing", () => {
    const truncated = scenario({ astronomy: false });
    const late = { ...day, isToday: true, now: truncated.at(21), range: truncated.range };
    expect(bestTimesCell(truncated.model, late)).toMatchObject({ value: "Unavailable" });
  });

  it("says so when nothing is rated High", () => {
    const quiet = scenario({ sun: { sunrise: 3, sunset: 21, first: null, last: null } });
    expect(bestTimesCell(quiet.model, { ...day, range: quiet.range })).toMatchObject({
      value: "None",
      detail: "Nothing rated High or Peak",
    });
  });

  describe("next favorable window", () => {
    const today = { ...day, isToday: true };

    it("names the next window ahead with its Peak, and the ones after it that day", () => {
      const cell = nextWindowCell(s.model, { ...today, now: s.at(2) });
      expect(cell).toMatchObject({ label: "Next favorable window", value: "4:30–6:30 AM", note: "Then 7:15–8:00 PM" });
      expect(cell.detail).toContain("Peak activity (4/4) throughout");
    });

    it("calls a window with no Peak High throughout", () => {
      const plain = scenario();
      const ctx = { ...today, range: plain.range, now: plain.at(2) };
      expect(nextWindowCell(plain.model, ctx)).toMatchObject({
        value: "4:30–6:30 AM",
        detail: "High activity (3/4) throughout",
      });
    });

    it("separates the Peak inside a window from the window itself", () => {
      const wide = scenario({ periods: [[5, 6, "major"]] });
      const ctx = { ...today, range: wide.range, now: wide.at(2) };
      expect(nextWindowCell(wide.model, ctx)).toMatchObject({ value: "4:30–6:30 AM", detail: "Peak 5:00–6:00 AM" });
    });

    it("says when a window is under way and when it ends", () => {
      expect(nextWindowCell(s.model, { ...today, now: s.at(5) })).toMatchObject({
        label: "Favorable window now",
        value: "Until 6:30 AM",
      });
    });

    it("carries on into tomorrow, with its date, once tonight's windows are done", () => {
      const cell = nextWindowCell(s.model, { ...today, now: s.at(21) });
      expect(cell).toMatchObject({ label: "Next favorable window", value: "Tomorrow 4:30–6:30 AM" });
      expect(cell.detail).toMatch(/^Thu, Jun 11 · /);
    });

    it("is the day's best window on other days", () => {
      expect(nextWindowCell(s.model, day)).toMatchObject({ id: "best-times", label: "Best fishing windows" });
    });

    it("is unavailable rather than none when tide predictions are missing", () => {
      const none = scenario({ tides: null });
      expect(nextWindowCell(none.model, { ...today, range: none.range, now: none.at(10) })).toMatchObject({
        value: "Unavailable",
      });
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
  describe("conditions now", () => {
    it("pairs the current weather with the current wind, naming the source", () => {
      expect(conditionsNowCell(weather, ctx)).toMatchObject({
        id: "conditions",
        label: "Conditions now",
        value: "48°F",
        detail: "Mostly clear · precip 15%",
        note: "Wind 12 kn NW, gusts 18 kn · forecast",
      });
    });

    it("says a wind the station did not report is not reported, rather than calm", () => {
      const quiet: WeatherData = {
        ...weather,
        hourly: [{ ...weather.hourly[0], basis: "observed", windSpeedMs: null, windGustMs: null, windFromDeg: null }],
      };
      expect(conditionsNowCell(quiet, ctx).note).toBe("Wind not reported this hour");
    });

    it("marks measured hours as measured and leaves a missing gust out", () => {
      const measured: WeatherData = {
        ...weather,
        hourly: [{ ...weather.hourly[0], basis: "observed", windGustMs: null }],
      };
      expect(conditionsNowCell(measured, ctx).note).toBe("Wind 12 kn NW · measured");
    });

    it("is the day's range and peak wind on other days", () => {
      expect(conditionsNowCell(weather, { ...ctx, isToday: false })).toMatchObject({
        label: "Weather and wind",
        value: "52°F / 41°F",
        note: "Peak wind 16 kn SW",
      });
    });
  });

  it("gives today's high and low with the day's sky, and nothing on other days", () => {
    expect(dayRangeCell(weather, ctx)).toMatchObject({
      label: "Today's high and low",
      value: "52°F / 41°F",
      detail: "Rain · precip 80%",
    });
    expect(dayRangeCell(weather, { ...ctx, isToday: false })).toBeNull();
  });

  it("says so when the day has too few hours to give a peak wind", () => {
    expect(weatherCells({ ...weather, daily: [] }, ctx)[0]).toMatchObject({
      value: "—",
      detail: "Too few hours reported to summarize",
    });
  });
});

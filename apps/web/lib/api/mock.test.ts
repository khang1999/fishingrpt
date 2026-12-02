import { describe, expect, it } from "vitest";

import { formatTime, localDateOf, todayIn } from "@/lib/format/time";
import { forecastWeek } from "@/lib/forecast/selected-date";

import { ForecastRequestError } from "./client";
import { MockForecastClient, parseMockParam } from "./mock";

const NO_LATENCY = { tides: 0, astronomy: 0, weather: 0, water: 0 };
const TZ = "America/New_York";
// A date after a DST change relative to the fixture week, to prove local clock times survive the shift
const NOW = Date.parse("2027-04-14T14:00:00Z");

function client(behaviors = {}) {
  return new MockForecastClient({ latency: NO_LATENCY, behaviors, now: () => NOW });
}

function available<T>(result: { status: string; data?: T }): T {
  expect(result.status).toBe("available");
  return result.data as T;
}

describe("MockForecastClient", () => {
  const today = todayIn(TZ, NOW);
  const week = forecastWeek(today);

  it("shifts the fixture week onto the current week", async () => {
    const astronomy = available(await client().getAstronomy("rudee-inlet"));
    const dates = astronomy.days.map((d) => d.date);
    for (const date of week) expect(dates).toContain(date);

    const tides = available(await client().getTides("rudee-inlet"));
    const eventDays = new Set(tides.events.map((e) => localDateOf(e.time, TZ)));
    for (const date of week) expect(eventDays.has(date)).toBe(true);

    const weather = available(await client().getWeather("rudee-inlet"));
    const hours = weather.hourly.filter((h) => localDateOf(h.time, TZ) === today);
    expect(hours.length).toBe(24);
  });

  it("serves today's elapsed hours as station reports and the rest as forecast", async () => {
    const weather = available(await client().getWeather("rudee-inlet"));
    const hours = weather.hourly.filter((h) => localDateOf(h.time, TZ) === today);
    // 14:00Z is 10:00 in New York: hours 0 to 9 have finished
    const observed = hours.filter((h) => h.basis === "observed");
    expect(observed).toHaveLength(10);
    expect(hours.slice(10).every((h) => h.basis === "forecast")).toBe(true);
    for (const h of observed) {
      expect(h.precipProbability).toBeNull();
      expect(h.observation?.stationId).toBe("KDEMO");
    }
    expect(observed.some((h) => h.windGustMs === null)).toBe(true);
    expect(weather.observations.status).toBe("available");

    const day = weather.daily.find((d) => d.date === today)!;
    expect(day.basis).toBe("combined");
    expect(day.coverage.observedHours).toBe(10);
    expect(day.observed?.hours).toBe(10);
    expect(day.forecast?.hours).toBe(14);
    expect(day.windSpeedMaxMs).toBe(Math.max(day.observed!.windSpeedMaxMs!, day.forecast!.windSpeedMaxMs!));
    expect(weather.daily.filter((d) => d.date !== today).every((d) => d.basis === "forecast")).toBe(true);
  });

  it("preserves local clock times across a DST change", async () => {
    const raw = (await import("../../fixtures/rudee-inlet.json")).default;
    const astronomy = available(await client().getAstronomy("rudee-inlet"));
    const fixtureDay = raw.astronomy.data.days.find((d: { date: string }) => d.date === raw.baseDate)!;
    const shiftedDay = astronomy.days.find((d) => d.date === today)!;
    expect(formatTime(shiftedDay.sunrise!, TZ, "24h")).toBe(formatTime(fixtureDay.sunrise!, TZ, "24h"));
  });

  it("returns identical data on every request", async () => {
    const a = await client().getWeather("rudee-inlet");
    const b = await client().getWeather("rudee-inlet");
    expect(a).toEqual(b);
  });

  it("labels data as demonstration with sources and freshness", async () => {
    const result = await client().getTides("rudee-inlet");
    if (result.status === "unavailable") throw new Error("expected data");
    expect(result.meta.isDemonstration).toBe(true);
    expect(result.meta.sources[0].provider).toBe("NOAA CO-OPS");
    expect(Date.parse(result.meta.fetchedAt)).toBeLessThan(NOW);
    expect(Date.parse(result.meta.expiresAt)).toBeGreaterThan(NOW);
  });

  it("moves water observations to just before now", async () => {
    const water = available(await client().getWater("rudee-inlet"));
    const observed = Date.parse(water.temperature!.latest.time);
    expect(observed).toBeLessThanOrEqual(NOW);
    expect(NOW - observed).toBeLessThan(15 * 60_000);
  });

  it("reports a location without water stations as unavailable", async () => {
    const result = await client().getWater("hatteras-inlet");
    expect(result.status).toBe("unavailable");
  });

  it("simulates failures, stale data and unavailable datasets", async () => {
    await expect(client({ weather: "fail" }).getWeather("rudee-inlet")).rejects.toBeInstanceOf(ForecastRequestError);
    expect((await client({ tides: "stale" }).getTides("rudee-inlet")).status).toBe("stale");
    expect((await client({ water: "unavailable" }).getWater("rudee-inlet")).status).toBe("unavailable");
  });

  it("fails flaky datasets on page load and succeeds on a later retry", async () => {
    let now = NOW;
    const flaky = new MockForecastClient({ latency: NO_LATENCY, behaviors: { weather: "flaky" }, now: () => now });
    await expect(flaky.getWeather("rudee-inlet")).rejects.toBeInstanceOf(ForecastRequestError);
    now += 5000;
    expect((await flaky.getWeather("rudee-inlet")).status).toBe("available");
  });

  it("rejects unknown locations", async () => {
    await expect(client().getTides("atlantis")).rejects.toBeInstanceOf(ForecastRequestError);
  });
});

describe("parseMockParam", () => {
  it("parses behaviors and latency", () => {
    const parsed = parseMockParam("slow,fail-weather,stale-water");
    expect(parsed.latency.weather).toBeGreaterThan(1000);
    expect(parsed.behaviors).toEqual({ weather: "fail", water: "stale" });
  });

  it("expands -all and ignores unknown tokens", () => {
    const parsed = parseMockParam("unavailable-all,explode-tides");
    expect(parsed.behaviors).toEqual({
      tides: "unavailable",
      astronomy: "unavailable",
      weather: "unavailable",
      water: "unavailable",
    });
  });
});

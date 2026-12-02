import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import type { SpotFixture } from "@/lib/api/fixture";
import { SPOTS } from "@/lib/catalog";
import { addDays, localDateOf, localDayRange } from "@/lib/format/time";
import type { DailyAstronomy, SolunarEvent, TideCurve } from "@/lib/types";
import { buildFixture } from "@/scripts/fixtures/build";

const MINUTE_MS = 60_000;

function load(id: string): SpotFixture {
  return JSON.parse(readFileSync(path.join(__dirname, `${id}.json`), "utf8"));
}

function curveAt(curve: TideCurve, ms: number): number {
  const step = curve.intervalMinutes * MINUTE_MS;
  const x = (ms - Date.parse(curve.start)) / step;
  const i = Math.floor(x);
  const a = curve.heightsM[i];
  const b = curve.heightsM[Math.min(i + 1, curve.heightsM.length - 1)];
  return a + (b - a) * (x - i);
}

const MOON_FIELD: Record<SolunarEvent, keyof DailyAstronomy> = {
  moonrise: "moonrise",
  moonset: "moonset",
  "moon-transit": "moonTransit",
  "moon-opposite-transit": "moonOppositeTransit",
};

describe.each(SPOTS.map((s) => [s.id, s] as const))("fixture %s", (id, spot) => {
  const fixture = load(id);
  const tz = spot.timezone;

  it("matches the generator exactly (deterministic, not hand-edited)", () => {
    expect(JSON.parse(JSON.stringify(buildFixture(spot)))).toEqual(fixture);
  });

  it("covers every padded day with an evenly sampled tide curve", () => {
    const { curve } = fixture.tides.data;
    const [start] = localDayRange(fixture.startDate, tz);
    const [, end] = localDayRange(addDays(fixture.startDate, fixture.days - 1), tz);
    expect(Date.parse(curve.start)).toBe(start);
    expect(curve.heightsM.length).toBe((end - start) / (curve.intervalMinutes * MINUTE_MS) + 1);
    expect(curve.heightsM.every(Number.isFinite)).toBe(true);
  });

  it("places tide events on the peaks and troughs of the curve", () => {
    const { curve, events } = fixture.tides.data;
    const step = curve.intervalMinutes * MINUTE_MS;
    const curveStart = Date.parse(curve.start);
    for (const event of events) {
      const t = Date.parse(event.time);
      expect(Math.abs(curveAt(curve, t) - event.heightM)).toBeLessThan(0.005);
      for (let dt = -90 * MINUTE_MS; dt <= 90 * MINUTE_MS; dt += step) {
        const i = Math.round((t + dt - curveStart) / step);
        const h = curve.heightsM[i];
        if (h === undefined) continue;
        if (event.type === "high") expect(h).toBeLessThanOrEqual(event.heightM + 0.002);
        else expect(h).toBeGreaterThanOrEqual(event.heightM - 0.002);
      }
    }
  });

  it("alternates high and low tides in time order", () => {
    const { events } = fixture.tides.data;
    for (let i = 1; i < events.length; i++) {
      expect(events[i].type).not.toBe(events[i - 1].type);
      expect(Date.parse(events[i].time)).toBeGreaterThan(Date.parse(events[i - 1].time));
      if (events[i].type === "high") expect(events[i].heightM).toBeGreaterThan(events[i - 1].heightM);
    }
  });

  it("centers each solunar period on a moon event of that day", () => {
    const { days, solunar } = fixture.astronomy.data;
    for (const period of solunar) {
      const start = Date.parse(period.start);
      const end = Date.parse(period.end);
      const center = Date.parse(period.eventTime);
      expect((start + end) / 2).toBe(center);
      expect((end - start) / MINUTE_MS).toBe(period.type === "major" ? 120 : 60);
      expect(period.type === "major").toBe(
        period.event === "moon-transit" || period.event === "moon-opposite-transit",
      );
      const day = days.find((d) => d.date === localDateOf(center, tz));
      expect(day?.[MOON_FIELD[period.event]], `${period.event} ${period.eventTime}`).toBe(period.eventTime);
    }
    for (const day of days) {
      for (const [event, field] of Object.entries(MOON_FIELD)) {
        const time = day[field];
        if (time !== null) expect(solunar.some((p) => p.event === event && p.eventTime === time)).toBe(true);
      }
    }
  });

  it("orders the sun's daily events and keeps moon values in range", () => {
    const { days } = fixture.astronomy.data;
    expect(days.map((d) => d.date)).toEqual(
      Array.from({ length: fixture.days }, (_, i) => addDays(fixture.startDate, i)),
    );
    for (const d of days) {
      const order = [d.firstLight, d.sunrise, d.sunset, d.lastLight].map((t) => Date.parse(t!));
      expect([...order].sort((a, b) => a - b)).toEqual(order);
      for (const t of [d.firstLight, d.sunrise, d.sunset, d.lastLight]) expect(localDateOf(t!, tz)).toBe(d.date);
      expect(d.moonIllumination).toBeGreaterThanOrEqual(0);
      expect(d.moonIllumination).toBeLessThanOrEqual(1);
    }
  });

  it("has continuous hourly weather aligned to local days", () => {
    const { hourly, daily } = fixture.weather.data;
    const [start] = localDayRange(fixture.startDate, tz);
    expect(Date.parse(hourly[0].time)).toBe(start);
    for (let i = 1; i < hourly.length; i++) {
      expect(Date.parse(hourly[i].time) - Date.parse(hourly[i - 1].time)).toBe(60 * MINUTE_MS);
    }
    for (const h of hourly) {
      expect(h.windGustMs!).toBeGreaterThanOrEqual(h.windSpeedMs!);
      expect(h.precipProbability).toBeGreaterThanOrEqual(0);
      expect(h.precipProbability).toBeLessThanOrEqual(1);
      expect(h.windFromDeg).toBeGreaterThanOrEqual(0);
      expect(h.windFromDeg).toBeLessThan(360);
    }
    expect(daily).toHaveLength(fixture.days);
    for (const d of daily) expect(d.highC).toBeGreaterThanOrEqual(d.lowC);
  });

  it("reports missing water measurements as null, never zero", () => {
    if ("unavailable" in fixture.water) {
      expect(fixture.water.unavailable.length).toBeGreaterThan(0);
      return;
    }
    const w = fixture.water.data;
    const observedAt = Date.parse(fixture.observedAt);
    if (w.temperature) {
      expect(Date.parse(w.temperature.latest.time)).toBeLessThanOrEqual(observedAt);
      expect(w.temperature.latest.value).toBe(w.temperature.recent.at(-1)!.valueC);
    }
    if (w.waves) expect(w.waves.value.heightM).toBeGreaterThan(0);
    if (w.currents) {
      for (const e of w.currents.events) {
        if (e.type === "slack") expect(e.directionToDeg).toBeNull();
        else expect(e.speedMs).toBeGreaterThan(0);
      }
    }
  });
});

describe("demonstration coverage", () => {
  it("includes deliberate gaps so unavailable states are exercised", () => {
    const fixtures = SPOTS.map((s) => load(s.id));
    expect(fixtures.some((f) => "unavailable" in f.water)).toBe(true);
    const waters = fixtures.flatMap((f) => ("data" in f.water ? [f.water.data] : []));
    expect(waters.some((w) => w.currents === null)).toBe(true);
    expect(waters.some((w) => w.waves === null)).toBe(true);
    expect(waters.some((w) => w.waves?.source.kind === "forecast")).toBe(true);
    expect(waters.some((w) => w.temperature?.latest.source.isNearbyStation)).toBe(true);
  });
});

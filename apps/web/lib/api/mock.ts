import { getSpot } from "@/lib/catalog";
import { addDays, daysBetween, startOfLocalDay, toInstant, todayIn } from "@/lib/format/time";
import type {
  AstronomyData,
  DataSource,
  DatasetMeta,
  DatasetResult,
  Instant,
  TideData,
  WaterData,
  WeatherData,
} from "@/lib/types";

import { DATASET_LABELS, ForecastRequestError, type DatasetName, type ForecastClient } from "./client";
import type { SpotFixture } from "./fixture";

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

export type MockBehavior = "fail" | "flaky" | "stale" | "unavailable";

export interface MockOptions {
  /** Simulated latency per dataset, in ms. */
  latency: Record<DatasetName, number>;
  behaviors: Partial<Record<DatasetName, MockBehavior>>;
  /** Injected clock for tests. */
  now: () => number;
}

/** Different latencies let sections visibly populate independently. */
const DEFAULT_LATENCY: Record<DatasetName, number> = {
  tides: 250,
  astronomy: 150,
  weather: 450,
  water: 700,
};

const SLOW_LATENCY: Record<DatasetName, number> = {
  tides: 1800,
  astronomy: 1200,
  weather: 2600,
  water: 3400,
};

const DATASETS: DatasetName[] = ["tides", "astronomy", "weather", "water"];

/**
 * Parses `?mock=` values, comma separated:
 *   slow, fail-weather, flaky-tides, stale-water, unavailable-weather, fail-all
 */
export function parseMockParam(param: string | null): Pick<MockOptions, "latency" | "behaviors"> {
  const behaviors: MockOptions["behaviors"] = {};
  let latency = DEFAULT_LATENCY;
  for (const token of (param ?? "").split(",").map((t) => t.trim()).filter(Boolean)) {
    if (token === "slow") {
      latency = SLOW_LATENCY;
      continue;
    }
    const [behavior, dataset] = token.split("-") as [string, string];
    if (!["fail", "flaky", "stale", "unavailable"].includes(behavior)) continue;
    const targets = dataset === "all" ? DATASETS : DATASETS.filter((d) => d === dataset);
    for (const d of targets) behaviors[d] = behavior as MockBehavior;
  }
  return { latency, behaviors };
}

/** How long each dataset stays fresh, mirroring the backend cache policy. */
const FRESHNESS: Record<DatasetName, { age: number; ttl: number }> = {
  tides: { age: 2 * HOUR_MS, ttl: 24 * HOUR_MS },
  astronomy: { age: 3 * HOUR_MS, ttl: 24 * HOUR_MS },
  weather: { age: 35 * MINUTE_MS, ttl: HOUR_MS },
  water: { age: 6 * MINUTE_MS, ttl: 30 * MINUTE_MS },
};

const fixtureCache = new Map<string, Promise<SpotFixture>>();

function loadFixture(spotId: string): Promise<SpotFixture> {
  let pending = fixtureCache.get(spotId);
  if (!pending) {
    pending = import(`../../fixtures/${spotId}.json`).then(
      (mod: { default: SpotFixture }) => mod.default,
    );
    fixtureCache.set(spotId, pending);
  }
  return pending;
}

const shiftInstant = (time: Instant, ms: number) => toInstant(Date.parse(time) + ms);
const shiftNullable = (time: Instant | null, ms: number) => (time === null ? null : shiftInstant(time, ms));

/** Maps the fixture week onto the current week, preserving local clock times. */
interface Shift {
  days: number;
  ms: number;
}

function shiftTides(data: TideData, s: Shift): TideData {
  return {
    ...data,
    curve: { ...data.curve, start: shiftInstant(data.curve.start, s.ms) },
    events: data.events.map((e) => ({ ...e, time: shiftInstant(e.time, s.ms) })),
  };
}

function shiftAstronomy(data: AstronomyData, s: Shift): AstronomyData {
  return {
    days: data.days.map((d) => ({
      ...d,
      date: addDays(d.date, s.days),
      firstLight: shiftNullable(d.firstLight, s.ms),
      sunrise: shiftNullable(d.sunrise, s.ms),
      sunset: shiftNullable(d.sunset, s.ms),
      lastLight: shiftNullable(d.lastLight, s.ms),
      moonrise: shiftNullable(d.moonrise, s.ms),
      moonset: shiftNullable(d.moonset, s.ms),
      moonTransit: shiftNullable(d.moonTransit, s.ms),
      moonOppositeTransit: shiftNullable(d.moonOppositeTransit, s.ms),
    })),
    solunar: data.solunar.map((p) => ({
      ...p,
      start: shiftInstant(p.start, s.ms),
      end: shiftInstant(p.end, s.ms),
      eventTime: shiftInstant(p.eventTime, s.ms),
    })),
  };
}

function shiftWeather(data: WeatherData, s: Shift): WeatherData {
  return {
    hourly: data.hourly.map((h) => ({ ...h, time: shiftInstant(h.time, s.ms) })),
    daily: data.daily.map((d) => ({
      ...d,
      date: addDays(d.date, s.days),
      coverage: {
        ...d.coverage,
        startsAt: shiftInstant(d.coverage.startsAt, s.ms),
        endsAt: shiftInstant(d.coverage.endsAt, s.ms),
      },
    })),
  };
}

/** Observations move to just before the real current time; current predictions follow the tides. */
function shiftWater(data: WaterData, tideShift: Shift, observationMs: number): WaterData {
  return {
    temperature: data.temperature && {
      latest: { ...data.temperature.latest, time: shiftInstant(data.temperature.latest.time, observationMs) },
      recent: data.temperature.recent.map((r) => ({ ...r, time: shiftInstant(r.time, observationMs) })),
    },
    waves: data.waves && { ...data.waves, time: shiftInstant(data.waves.time, observationMs) },
    salinityPsu: data.salinityPsu && { ...data.salinityPsu, time: shiftInstant(data.salinityPsu.time, observationMs) },
    currents: data.currents && {
      ...data.currents,
      events: data.currents.events.map((e) => ({ ...e, time: shiftInstant(e.time, tideShift.ms) })),
    },
  };
}

function waterSources(data: WaterData): DataSource[] {
  const sources = [
    data.temperature?.latest.source,
    data.currents?.source,
    data.waves?.source,
    data.salinityPsu?.source,
  ].filter((s): s is DataSource => Boolean(s));
  const seen = new Set<string>();
  return sources.filter((s) => {
    const key = `${s.provider}|${s.stationId}|${s.kind}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** "flaky" datasets fail during this window after the client is created, so a later retry succeeds. */
const FLAKY_WINDOW_MS = 1000;

export class MockForecastClient implements ForecastClient {
  private readonly options: MockOptions;
  private readonly createdAt: number;

  constructor(options: Partial<MockOptions> = {}) {
    this.options = {
      latency: options.latency ?? DEFAULT_LATENCY,
      behaviors: options.behaviors ?? {},
      now: options.now ?? Date.now,
    };
    this.createdAt = this.options.now();
  }

  getTides(spotId: string) {
    return this.request(spotId, "tides", (f, s) => ({
      sources: [f.tides.source],
      data: shiftTides(f.tides.data, s),
    }));
  }

  getAstronomy(spotId: string) {
    return this.request(spotId, "astronomy", (f, s) => ({
      sources: [f.astronomy.source],
      data: shiftAstronomy(f.astronomy.data, s),
    }));
  }

  getWeather(spotId: string) {
    return this.request(spotId, "weather", (f, s) => ({
      sources: [f.weather.source],
      data: shiftWeather(f.weather.data, s),
    }));
  }

  getWater(spotId: string) {
    return this.request<WaterData>(spotId, "water", (f, s, now) => {
      if ("unavailable" in f.water) return { unavailable: f.water.unavailable };
      const observationShift = now - Date.parse(f.observedAt);
      const data = shiftWater(f.water.data, s, observationShift);
      return { sources: waterSources(data), data };
    });
  }

  private async request<T>(
    spotId: string,
    dataset: DatasetName,
    build: (
      fixture: SpotFixture,
      shift: Shift,
      now: number,
    ) => { sources: DataSource[]; data: T } | { unavailable: string },
  ): Promise<DatasetResult<T>> {
    const spot = getSpot(spotId);
    if (!spot) throw new ForecastRequestError(dataset, `Unknown location ${spotId}`);

    const requestedAt = this.options.now();
    const [fixture] = await Promise.all([loadFixture(spotId), sleep(this.options.latency[dataset])]);
    const behavior = this.options.behaviors[dataset];
    const flakyFailure = behavior === "flaky" && requestedAt - this.createdAt < FLAKY_WINDOW_MS;

    if (behavior === "fail" || flakyFailure) {
      throw new ForecastRequestError(dataset, `${DATASET_LABELS[dataset]} could not be loaded.`);
    }
    if (behavior === "unavailable") {
      return { status: "unavailable", reason: `${DATASET_LABELS[dataset]} are not available for this location.` };
    }

    const now = this.options.now();
    const today = todayIn(spot.timezone, now);
    const shift: Shift = {
      days: daysBetween(fixture.baseDate, today),
      ms: startOfLocalDay(today, spot.timezone) - startOfLocalDay(fixture.baseDate, spot.timezone),
    };

    const built = build(fixture, shift, now);
    if ("unavailable" in built) return { status: "unavailable", reason: built.unavailable };

    const { age, ttl } = FRESHNESS[dataset];
    const stale = behavior === "stale";
    const fetchedAt = now - (stale ? ttl + 5 * HOUR_MS : age);
    const meta: DatasetMeta = {
      fetchedAt: toInstant(fetchedAt),
      expiresAt: toInstant(fetchedAt + ttl),
      sources: built.sources,
      isDemonstration: true,
    };
    return { status: stale ? "stale" : "available", meta, data: built.data };
  }
}

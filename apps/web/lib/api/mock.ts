import { getSpot } from "@/lib/catalog";
import { addDays, daysBetween, localDayRange, startOfLocalDay, toInstant, todayIn } from "@/lib/format/time";
import type {
  AstronomyData,
  DataSource,
  DatasetMeta,
  DailyWeather,
  DatasetResult,
  DaySlice,
  HourlyWeather,
  Instant,
  LocalDate,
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

/** Demonstration stand-in for the airport station behind today's elapsed hours. */
const DEMO_STATION: DataSource = {
  provider: "NWS",
  stationId: "KDEMO",
  stationName: "Demonstration airport",
  kind: "observed",
  isNearbyStation: true,
  distanceKm: 9.4,
  confidence: "high",
};

const maxOf = (values: (number | null)[]): number | null => {
  const present = values.filter((v): v is number => v !== null);
  return present.length ? Math.max(...present) : null;
};
const minOf = (values: (number | null)[]): number | null => {
  const present = values.filter((v): v is number => v !== null);
  return present.length ? Math.min(...present) : null;
};

function demoSlice(hours: HourlyWeather[]): DaySlice {
  return {
    hours: hours.length,
    highC: maxOf(hours.map((h) => h.temperatureC)),
    lowC: minOf(hours.map((h) => h.temperatureC)),
    windSpeedMaxMs: maxOf(hours.map((h) => h.windSpeedMs)),
    windGustMaxMs: maxOf(hours.map((h) => h.windGustMs)),
  };
}

/**
 * Today's elapsed hours become station reports, the way the API serves them, so the observed
 * styling can be developed against demonstration data. Some reports lack a gust or a sky
 * condition, as real ones do, and a station never reports a chance of rain.
 */
function observeElapsed(data: WeatherData, today: LocalDate, timeZone: string, now: number): WeatherData {
  const [dayStart] = localDayRange(today, timeZone);
  const elapsedEnd = Math.floor(now / HOUR_MS) * HOUR_MS;
  const hourly = data.hourly.map((h, i): HourlyWeather => {
    const t = Date.parse(h.time);
    if (t < dayStart || t + HOUR_MS > elapsedEnd) return h;
    return {
      ...h,
      basis: "observed",
      observation: { stationId: DEMO_STATION.stationId!, reportedAt: toInstant(t + 53 * MINUTE_MS) },
      condition: i % 4 === 0 ? null : h.condition,
      precipProbability: null,
      feelsLikeC: null,
      windGustMs: i % 3 === 0 ? null : h.windGustMs,
    };
  });

  const observedHours = hourly.filter((h) => h.basis === "observed").length;
  if (observedHours === 0) return { ...data, hourly };

  const [, dayEnd] = localDayRange(today, timeZone);
  const dayHours = hourly.filter((h) => Date.parse(h.time) >= dayStart && Date.parse(h.time) < dayEnd);
  const observed = dayHours.filter((h) => h.basis === "observed");
  const forecast = dayHours.filter((h) => h.basis === "forecast");
  const whole = demoSlice(dayHours);
  const daily = data.daily.map((d): DailyWeather => {
    if (d.date !== today) return d;
    return {
      ...d,
      coverage: { ...d.coverage, observedHours },
      basis: forecast.length ? "combined" : "observed",
      observed: demoSlice(observed),
      ...(forecast.length ? { forecast: demoSlice(forecast) } : {}),
      highC: whole.highC ?? d.highC,
      lowC: whole.lowC ?? d.lowC,
      windSpeedMaxMs: whole.windSpeedMaxMs ?? d.windSpeedMaxMs,
      windGustMaxMs: whole.windGustMaxMs,
      precipProbabilityMax: maxOf(forecast.map((h) => h.precipProbability)),
    };
  });

  return {
    hourly,
    daily,
    observations: {
      status: "available",
      source: DEMO_STATION,
      fetchedAt: toInstant(now - 4 * MINUTE_MS),
      latestReportAt: toInstant(elapsedEnd - 7 * MINUTE_MS),
      reason: null,
    },
  };
}

function shiftWeather(data: WeatherData, s: Shift): WeatherData {
  return {
    ...data,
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
    return this.request(spotId, "weather", (f, s, now) => {
      const spot = getSpot(spotId)!;
      const shifted = shiftWeather(f.weather.data, s);
      const data = observeElapsed(shifted, todayIn(spot.timezone, now), spot.timezone, now);
      return {
        sources: data.observations.source ? [f.weather.source, data.observations.source] : [f.weather.source],
        data,
      };
    });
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

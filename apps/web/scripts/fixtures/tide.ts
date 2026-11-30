import { toInstant } from "@/lib/format/time";
import type { CurrentEvent, TideData, TideEvent } from "@/lib/types";

import type { TideModel, WaterConfig } from "./config";
import { round } from "./rng";

/** Constituent speeds in degrees per hour. */
const SPEED = { m2: 28.9841042, s2: 30.0, n2: 28.4397295, k1: 15.0410686, o1: 13.9430356 };
const EPOCH = Date.UTC(2026, 0, 1);
const HOUR_MS = 3_600_000;
const MINUTE_MS = 60_000;

/** Water level relative to mean sea level, in meters. */
function harmonicLevel(model: TideModel, ms: number): number {
  const hours = (ms - EPOCH) / HOUR_MS;
  const term = (amp: number, speed: number, phase: number) =>
    amp * Math.cos(((speed * hours - phase) * Math.PI) / 180);
  const sd = model.semidiurnalPhase;
  const d = model.diurnalPhase;
  return (
    term(model.m2, SPEED.m2, sd) +
    term(model.s2, SPEED.s2, sd + 30) +
    term(model.n2, SPEED.n2, sd - 25) +
    term(model.k1, SPEED.k1, d) +
    term(model.o1, SPEED.o1, d - 15)
  );
}

const datumCache = new WeakMap<TideModel, number>();

/** MLLW: the mean of each lunar day's lower low water over one synodic month. */
function mllw(model: TideModel): number {
  const cached = datumCache.get(model);
  if (cached !== undefined) return cached;
  const lunarDayMs = 24.8412 * HOUR_MS;
  const lows: number[] = [];
  for (let day = 0; day < 29; day++) {
    let lowest = Infinity;
    const start = EPOCH + day * lunarDayMs;
    for (let t = start; t < start + lunarDayMs; t += 5 * MINUTE_MS) {
      lowest = Math.min(lowest, harmonicLevel(model, t));
    }
    lows.push(lowest);
  }
  const datum = lows.reduce((a, b) => a + b, 0) / lows.length;
  datumCache.set(model, datum);
  return datum;
}

/** Height above MLLW in meters at an instant. */
export function tideHeight(model: TideModel, ms: number): number {
  return harmonicLevel(model, ms) - mllw(model);
}

/** Interior extrema of a minute-resolution series, refined to the minute. */
function extrema(startMs: number, endMs: number, f: (ms: number) => number) {
  const out: { ms: number; value: number; kind: "max" | "min" }[] = [];
  let prev = f(startMs);
  let cur = f(startMs + MINUTE_MS);
  for (let t = startMs + MINUTE_MS; t < endMs; t += MINUTE_MS) {
    const next = f(t + MINUTE_MS);
    if (cur >= prev && cur > next) out.push({ ms: t, value: cur, kind: "max" });
    else if (cur <= prev && cur < next) out.push({ ms: t, value: cur, kind: "min" });
    prev = cur;
    cur = next;
  }
  return out;
}

/** Minimum height difference between neighbouring events; smaller wiggles are not reported. */
const MIN_EVENT_RANGE_M = 0.03;

function dropInsignificant<T extends { value: number }>(events: T[]): T[] {
  const result = [...events];
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 0; i < result.length - 1; i++) {
      if (Math.abs(result[i].value - result[i + 1].value) < MIN_EVENT_RANGE_M) {
        result.splice(i, 2);
        changed = true;
        break;
      }
    }
  }
  return result;
}

export function buildTides(model: TideModel, startMs: number, endMs: number): TideData {
  const intervalMinutes = 10;
  const heightsM: number[] = [];
  for (let t = startMs; t <= endMs; t += intervalMinutes * MINUTE_MS) {
    heightsM.push(round(tideHeight(model, t), 3));
  }

  const events: TideEvent[] = dropInsignificant(
    extrema(startMs, endMs, (ms) => tideHeight(model, ms)),
  ).map((e) => ({
    time: toInstant(e.ms),
    type: e.kind === "max" ? "high" : "low",
    heightM: round(e.value, 3),
  }));

  return {
    datum: "MLLW",
    curve: { start: toInstant(startMs), intervalMinutes, heightsM },
    events,
  };
}

/**
 * Inlet currents follow the rate of change of the tide, lagged: maximum flood
 * comes during the rise and slack arrives after high and low water, not at them.
 */
export function buildCurrentEvents(
  model: TideModel,
  currents: NonNullable<WaterConfig["currents"]>,
  startMs: number,
  endMs: number,
): CurrentEvent[] {
  const lag = currents.lagMinutes * MINUTE_MS;
  const rate = (ms: number) => tideHeight(model, ms - lag + MINUTE_MS) - tideHeight(model, ms - lag);

  let peak = 0;
  for (let t = startMs; t < endMs; t += 10 * MINUTE_MS) peak = Math.max(peak, Math.abs(rate(t)));
  const speed = (ms: number) => (rate(ms) / peak) * currents.maxMs;

  const events: CurrentEvent[] = [];
  let prev = speed(startMs);
  for (let t = startMs + MINUTE_MS; t < endMs; t += MINUTE_MS) {
    const cur = speed(t);
    if (Math.sign(cur) !== Math.sign(prev) && prev !== 0) {
      events.push({ time: toInstant(t), type: "slack", speedMs: 0, directionToDeg: null });
    }
    prev = cur;
  }
  for (const e of extrema(startMs, endMs, speed)) {
    const flood = e.value > 0;
    if (Math.abs(e.value) < 0.1) continue;
    events.push({
      time: toInstant(e.ms),
      type: flood ? "max-flood" : "max-ebb",
      speedMs: round(Math.abs(e.value), 2),
      directionToDeg: flood ? currents.floodToDeg : (currents.floodToDeg + 180) % 360,
    });
  }
  return events.sort((a, b) => a.time.localeCompare(b.time));
}

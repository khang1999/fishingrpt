import type {
  DailyAstronomy,
  HourlyWeather,
  LocalDate,
  SolunarPeriod,
  SolunarPeriodType,
  TideCurve,
  TideEvent,
  TideEventType,
} from "@/lib/types";

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

export interface TimeRange {
  start: number;
  end: number;
}

const ms = (iso: string) => Date.parse(iso);

/* ── Tides ─────────────────────────────────────────────────────────── */

/** [time ms, height m] points covering the range, including one sample either side. */
export function tideSeries(curve: TideCurve, range: TimeRange): [number, number][] {
  const start = ms(curve.start);
  const step = curve.intervalMinutes * MINUTE_MS;
  const first = Math.max(0, Math.floor((range.start - start) / step));
  const last = Math.min(curve.heightsM.length - 1, Math.ceil((range.end - start) / step));
  const out: [number, number][] = [];
  for (let i = first; i <= last; i++) out.push([start + i * step, curve.heightsM[i]]);
  return out;
}

/** Linearly interpolated height, or null outside the curve. */
export function tideHeightAt(curve: TideCurve, at: number): number | null {
  const step = curve.intervalMinutes * MINUTE_MS;
  const x = (at - ms(curve.start)) / step;
  if (x < 0 || x > curve.heightsM.length - 1) return null;
  const i = Math.floor(x);
  const a = curve.heightsM[i];
  const b = curve.heightsM[Math.min(i + 1, curve.heightsM.length - 1)];
  return a + (b - a) * (x - i);
}

export type TideTrend = "rising" | "falling";

/** The tide rises after a low and falls after a high. */
export function tideTrendAt(events: readonly TideEvent[], at: number): TideTrend | null {
  const previous = [...events].reverse().find((e) => ms(e.time) <= at);
  if (!previous) return null;
  return previous.type === "low" ? "rising" : "falling";
}

export function eventsInRange(events: readonly TideEvent[], range: TimeRange): TideEvent[] {
  return events.filter((e) => ms(e.time) >= range.start && ms(e.time) < range.end);
}

export function nextTideEvent(events: readonly TideEvent[], after: number, type: TideEventType): TideEvent | null {
  return events.find((e) => e.type === type && ms(e.time) > after) ?? null;
}

export function previousTideEvent(events: readonly TideEvent[], at: number): TideEvent | null {
  return [...events].reverse().find((e) => ms(e.time) <= at) ?? null;
}

/* ── Tidal windows ─────────────────────────────────────────────────── */

export interface TidalWindow extends TimeRange {
  type: TideEventType;
  eventTime: number;
}

/** User-selected windows of ±hours around each tide event. */
export function tidalWindows(events: readonly TideEvent[], hours: number): TidalWindow[] {
  const half = hours * HOUR_MS;
  return events.map((e) => ({
    type: e.type,
    eventTime: ms(e.time),
    start: ms(e.time) - half,
    end: ms(e.time) + half,
  }));
}

export function overlapMs(a: TimeRange, b: TimeRange): number {
  return Math.max(0, Math.min(a.end, b.end) - Math.max(a.start, b.start));
}

/** Minutes of a period covered by any tidal window. Overlapping windows are not double counted. */
export function windowOverlapMinutes(period: TimeRange, windows: readonly TidalWindow[]): number {
  const covered = windows
    .map((w) => ({ start: Math.max(w.start, period.start), end: Math.min(w.end, period.end) }))
    .filter((w) => w.end > w.start)
    .sort((a, b) => a.start - b.start);
  let total = 0;
  let cursor = period.start;
  for (const w of covered) {
    const start = Math.max(w.start, cursor);
    if (w.end > start) {
      total += w.end - start;
      cursor = w.end;
    }
  }
  return Math.round(total / MINUTE_MS);
}

/* ── Solunar periods ───────────────────────────────────────────────── */

export function periodRange(p: SolunarPeriod): TimeRange {
  return { start: ms(p.start), end: ms(p.end) };
}

/** Periods that intersect the range, so one crossing midnight shows on both days. */
export function periodsInRange(periods: readonly SolunarPeriod[], range: TimeRange): SolunarPeriod[] {
  return periods.filter((p) => overlapMs(periodRange(p), range) > 0);
}

/** The period in progress at `at`, or the next one to start. */
export function currentOrNextPeriod(
  periods: readonly SolunarPeriod[],
  at: number,
  type: SolunarPeriodType,
): SolunarPeriod | null {
  return periods.find((p) => p.type === type && ms(p.end) > at) ?? null;
}

/* ── Weather ───────────────────────────────────────────────────────── */

export function hourlyInRange(hourly: readonly HourlyWeather[], range: TimeRange): HourlyWeather[] {
  return hourly.filter((h) => ms(h.time) >= range.start && ms(h.time) < range.end);
}

/** The forecast hour containing `at`. */
export function hourAt(hourly: readonly HourlyWeather[], at: number): HourlyWeather | null {
  return hourly.find((h) => at >= ms(h.time) && at < ms(h.time) + HOUR_MS) ?? null;
}

/* ── Astronomy ─────────────────────────────────────────────────────── */

export function astronomyFor(days: readonly DailyAstronomy[], date: LocalDate): DailyAstronomy | null {
  return days.find((d) => d.date === date) ?? null;
}

export interface LightRegion {
  start: number;
  end: number;
  kind: "night" | "twilight";
}

/**
 * Night and civil twilight within `range`, from that day's first light, sunrise, sunset and
 * last light. Days without a sunrise or sunset (polar day or night) get no shading.
 */
export function lightRegions(day: DailyAstronomy | null, range: TimeRange): LightRegion[] {
  if (!day?.sunrise || !day.sunset) return [];
  const sunrise = ms(day.sunrise);
  const sunset = ms(day.sunset);
  const dawn = day.firstLight ? ms(day.firstLight) : sunrise;
  const dusk = day.lastLight ? ms(day.lastLight) : sunset;
  const regions: LightRegion[] = [
    { start: range.start, end: dawn, kind: "night" },
    { start: dawn, end: sunrise, kind: "twilight" },
    { start: sunset, end: dusk, kind: "twilight" },
    { start: dusk, end: range.end, kind: "night" },
  ];
  return regions
    .map((r) => ({ ...r, start: Math.max(r.start, range.start), end: Math.min(r.end, range.end) }))
    .filter((r) => r.end > r.start);
}

/** Whether the sun is up at `at`, using that day's sunrise and sunset. */
export function isDaylight(day: DailyAstronomy | null, at: number): boolean {
  if (!day?.sunrise || !day.sunset) return true;
  return at >= ms(day.sunrise) && at < ms(day.sunset);
}

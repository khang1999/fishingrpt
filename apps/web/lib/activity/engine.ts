/**
 * Fishing activity: a four-level ordinal rating of how many documented activity factors line up.
 *
 * The method is specified in docs/FISHING_ACTIVITY_METHODOLOGY.md. In short, three factors are each
 * true or false at an instant and each adds one point to a base of one:
 *
 *   1. Moving tide:  all but the first and last sixth of every rise or fall between predicted
 *                    high and low tides (for a sinusoidal tide, where the rate of change is at
 *                    least half its peak).
 *   2. Low light:    within one hour of sunrise or sunset, widened to the whole of civil twilight
 *                    when that is longer.
 *   3. Solunar:      inside a major or minor solunar period.
 *
 * level = 1 + points, so 1 Low, 2 Moderate, 3 High, 4 Peak. The factors are counted equally because
 * the evidence supports no other weighting. Moon phase is context only and is not an input.
 *
 * This is an ordinal summary of traditional and documented factors. It is not a probability, not
 * species specific and not validated as a predictor of catch. Weather and hazards are never inputs,
 * so a high rating says nothing about whether conditions are safe.
 *
 * Everything is pure and deterministic: it reads the tide events and astronomy data already loaded
 * and works on absolute instants, so time zones, midnight and daylight saving only decide where a
 * local day starts and ends.
 */

import { localDayRange } from "@/lib/format/time";
import type { AstronomyData, LocalDate, SolunarPeriod, TideData } from "@/lib/types";

export const ACTIVITY_METHOD_VERSION = 1;

export type ActivityLevel = 1 | 2 | 3 | 4;

export const ACTIVITY_LEVELS: readonly ActivityLevel[] = [1, 2, 3, 4];

export const ACTIVITY_LABELS: Record<ActivityLevel, string> = {
  1: "Low",
  2: "Moderate",
  3: "High",
  4: "Peak",
};

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

/** Slack water: the first and last sixth of each rise or fall. */
const SLACK_FRACTION = 1 / 6;
/** Low light extends this far either side of sunrise and sunset. */
export const LOW_LIGHT_MARGIN_MS = HOUR_MS;
/** The backend builds periods from moon events inside the forecast, so edge periods can be missing. */
const SOLUNAR_EDGE_MS = HOUR_MS;
/** Runs shorter than this are not listed as fishing windows. Display only; ratings are unchanged. */
export const MIN_WINDOW_MS = 30 * MINUTE_MS;
/** The daily rating is the highest level held for this many consecutive hourly ratings. */
export const SUSTAINED_HOURS = 2;
/** The lowest level that counts as a favorable window. */
export const FAVORABLE_LEVEL: ActivityLevel = 3;
/** How many windows the day's timeline lane highlights: a couple, the strongest. */
export const HIGHLIGHT_LIMIT = 2;

/** Inputs a rating can be missing. Weather is not one of them. */
export type MissingInput = "tides" | "sunlight" | "solunar";

export const MISSING_LABELS: Record<MissingInput, string> = {
  tides: "tide predictions",
  sunlight: "sunrise and sunset",
  solunar: "fishing periods",
};

export interface TimeSpan {
  start: number;
  end: number;
}

export type TideDirection = "rising" | "falling";
export type LightKind = "dawn" | "dusk";

/** Which factors hold at an instant, with enough detail to explain them. */
export interface ActivityFactors {
  /** Null during slack water. */
  tide: { direction: TideDirection } | null;
  light: { kind: LightKind } | null;
  solunar: SolunarPeriod | null;
}

export type ActivityReading =
  | { available: true; level: ActivityLevel; factors: ActivityFactors }
  | { available: false; missing: MissingInput[] };

export interface ActivityHour extends TimeSpan {
  reading: ActivityReading;
}

/** A continuous favorable stretch: every moment is High or Peak. */
export interface ActivityWindow extends TimeSpan {
  /** The highest level reached inside the window. */
  level: ActivityLevel;
  /** The Peak stretches inside the window, if any. */
  peaks: TimeSpan[];
  /** Primary windows contain Peak; with no Peak anywhere in the range, every window is primary. */
  kind: "primary" | "secondary";
}

/** A stretch with one rating. `level` is null where the rating cannot be computed. */
export interface ActivitySpan extends TimeSpan {
  level: ActivityLevel | null;
}

export interface DayActivity {
  /** Null when any hour of the day cannot be rated. */
  level: ActivityLevel | null;
  missing: MissingInput[];
  hours: ActivityHour[];
  windows: ActivityWindow[];
}

export interface ActivityInput {
  tides: Pick<TideData, "events"> | null;
  astronomy: AstronomyData | null;
  timeZone: string;
}

export interface ActivityModel {
  /** The rating at an instant, held constant between factor boundaries. */
  at(t: number): ActivityReading;
  /** One rating per clock hour of the range, each taken at the middle of the hour. */
  hours(range: TimeSpan): ActivityHour[];
  /** Favorable windows (High or Peak runs) with exact boundaries, clipped to the range. */
  windows(range: TimeSpan): ActivityWindow[];
  /**
   * The range cut at every instant a factor changes and merged where neighbors share a rating, so each
   * span has the exact boundaries the rating changes at. Same ratings as `at`, for drawing intervals.
   */
  spans(range: TimeSpan): ActivitySpan[];
  /**
   * The strongest `limit` windows of the range as High and Peak spans, in time order, for the timeline lane.
   * Presentation only: ratings and the window list are unchanged, and a day with fewer windows shows fewer.
   */
  highlights(range: TimeSpan, limit?: number): ActivitySpan[];
  day(range: TimeSpan): DayActivity;
}

export function levelFor(factors: ActivityFactors): ActivityLevel {
  const points = Number(factors.tide !== null) + Number(factors.light !== null) + Number(factors.solunar !== null);
  return (1 + points) as ActivityLevel;
}

const ms = (iso: string) => Date.parse(iso);
const contains = (span: TimeSpan, t: number) => t >= span.start && t < span.end;

function tideSpans(tides: ActivityInput["tides"]): { known: TimeSpan[]; moving: (TimeSpan & { direction: TideDirection })[] } {
  const events = [...(tides?.events ?? [])].sort((a, b) => ms(a.time) - ms(b.time));
  const known: TimeSpan[] = [];
  const moving: (TimeSpan & { direction: TideDirection })[] = [];
  for (let i = 0; i + 1 < events.length; i++) {
    const a = events[i];
    const b = events[i + 1];
    const start = ms(a.time);
    const end = ms(b.time);
    // Predictions alternate high and low. Anything else means an event is missing, so the span is unknown.
    if (a.type === b.type || !(end > start)) continue;
    known.push({ start, end });
    const slack = (end - start) * SLACK_FRACTION;
    moving.push({
      start: start + slack,
      end: end - slack,
      direction: a.type === "low" ? "rising" : "falling",
    });
  }
  return { known, moving };
}

function lightSpans(astronomy: AstronomyData | null, timeZone: string) {
  const known: TimeSpan[] = [];
  const lights: (TimeSpan & { kind: LightKind })[] = [];
  for (const day of astronomy?.days ?? []) {
    // A day without both a sunrise and a sunset (polar day or night) has no defined dawn or dusk
    if (!day.sunrise || !day.sunset) continue;
    const [start, end] = localDayRange(day.date, timeZone);
    known.push({ start, end });
    const sunrise = ms(day.sunrise);
    const sunset = ms(day.sunset);
    const firstLight = day.firstLight ? ms(day.firstLight) : sunrise;
    const lastLight = day.lastLight ? ms(day.lastLight) : sunset;
    lights.push({
      start: Math.min(firstLight, sunrise - LOW_LIGHT_MARGIN_MS),
      end: sunrise + LOW_LIGHT_MARGIN_MS,
      kind: "dawn",
    });
    lights.push({
      start: sunset - LOW_LIGHT_MARGIN_MS,
      end: Math.max(lastLight, sunset + LOW_LIGHT_MARGIN_MS),
      kind: "dusk",
    });
  }
  return { known, lights };
}

function solunarKnown(astronomy: AstronomyData | null, timeZone: string): TimeSpan[] {
  const days = [...(astronomy?.days ?? [])].map((d) => d.date).sort();
  if (days.length === 0) return [];
  const start = localDayRange(days[0] as LocalDate, timeZone)[0] + SOLUNAR_EDGE_MS;
  const end = localDayRange(days[days.length - 1] as LocalDate, timeZone)[1] - SOLUNAR_EDGE_MS;
  return end > start ? [{ start, end }] : [];
}

export function buildActivityModel(input: ActivityInput): ActivityModel {
  const tide = tideSpans(input.tides);
  const light = lightSpans(input.astronomy, input.timeZone);
  const solunarCoverage = solunarKnown(input.astronomy, input.timeZone);
  const periods = input.astronomy?.solunar ?? [];
  const periodSpans = periods.map((p) => ({ period: p, start: ms(p.start), end: ms(p.end) }));

  const covered = (spans: readonly TimeSpan[], t: number) => spans.some((s) => contains(s, t));

  function at(t: number): ActivityReading {
    const missing: MissingInput[] = [];
    if (!covered(tide.known, t)) missing.push("tides");
    if (!covered(light.known, t)) missing.push("sunlight");
    if (!covered(solunarCoverage, t)) missing.push("solunar");
    if (missing.length > 0) return { available: false, missing };

    const movingSpan = tide.moving.find((s) => contains(s, t));
    const lightSpan = light.lights.find((s) => contains(s, t));
    // Overlapping major and minor periods are one factor, not two
    const period = periodSpans.find((s) => contains(s, t));
    const factors: ActivityFactors = {
      tide: movingSpan ? { direction: movingSpan.direction } : null,
      light: lightSpan ? { kind: lightSpan.kind } : null,
      solunar: period ? period.period : null,
    };
    return { available: true, level: levelFor(factors), factors };
  }

  /** Every instant at which any factor or coverage changes, inside the range. */
  function boundaries(range: TimeSpan): number[] {
    const points = new Set<number>([range.start, range.end]);
    const add = (spans: readonly TimeSpan[]) => {
      for (const s of spans) {
        if (s.start > range.start && s.start < range.end) points.add(s.start);
        if (s.end > range.start && s.end < range.end) points.add(s.end);
      }
    };
    add(tide.known);
    add(tide.moving);
    add(light.known);
    add(light.lights);
    add(solunarCoverage);
    add(periodSpans);
    return [...points].sort((a, b) => a - b);
  }

  function windows(range: TimeSpan): ActivityWindow[] {
    const edges = boundaries(range);
    const runs: { start: number; end: number; level: ActivityLevel; peaks: TimeSpan[] }[] = [];
    for (let i = 0; i + 1 < edges.length; i++) {
      const start = edges[i];
      const end = edges[i + 1];
      const reading = at(start + (end - start) / 2);
      if (!reading.available || reading.level < FAVORABLE_LEVEL) continue;
      let run = runs[runs.length - 1];
      if (run && run.end === start) run.end = end;
      else {
        run = { start, end, level: FAVORABLE_LEVEL, peaks: [] };
        runs.push(run);
      }
      if (reading.level === 4) {
        run.level = 4;
        const peak = run.peaks[run.peaks.length - 1];
        if (peak && peak.end === start) peak.end = end;
        else run.peaks.push({ start, end });
      }
    }
    const listed = runs.filter((r) => r.end - r.start >= MIN_WINDOW_MS);
    // Windows with a Peak lead and the rest are secondary. With no Peak, High is the best the day offers.
    const hasPeak = listed.some((r) => r.level === 4);
    return listed.map((r) => ({
      ...r,
      kind: !hasPeak || r.level === 4 ? ("primary" as const) : ("secondary" as const),
    }));
  }

  function spans(range: TimeSpan): ActivitySpan[] {
    const edges = boundaries(range);
    const out: ActivitySpan[] = [];
    for (let i = 0; i + 1 < edges.length; i++) {
      const start = edges[i];
      const end = edges[i + 1];
      const reading = at(start + (end - start) / 2);
      const level = reading.available ? reading.level : null;
      const last = out[out.length - 1];
      if (last && last.end === start && last.level === level) last.end = end;
      else out.push({ start, end, level });
    }
    return out;
  }

  function highlights(range: TimeSpan, limit = HIGHLIGHT_LIMIT): ActivitySpan[] {
    const strength = (w: ActivityWindow) => [
      w.level,
      w.peaks.reduce((total, p) => total + (p.end - p.start), 0),
      w.end - w.start,
    ];
    const ranked = [...windows(range)].sort((a, b) => {
      const [x, y] = [strength(a), strength(b)];
      return y[0] - x[0] || y[1] - x[1] || y[2] - x[2] || a.start - b.start;
    });
    return ranked
      .slice(0, limit)
      .sort((a, b) => a.start - b.start)
      .flatMap((w) => spans(w).filter((s) => s.level !== null && s.level >= FAVORABLE_LEVEL));
  }

  function hours(range: TimeSpan): ActivityHour[] {
    const out: ActivityHour[] = [];
    for (let start = range.start; start < range.end; start += HOUR_MS) {
      const end = Math.min(start + HOUR_MS, range.end);
      out.push({ start, end, reading: at(start + (end - start) / 2) });
    }
    return out;
  }

  function day(range: TimeSpan): DayActivity {
    const hourly = hours(range);
    const missing = new Set<MissingInput>();
    for (const h of hourly) if (!h.reading.available) h.reading.missing.forEach((m) => missing.add(m));

    let level: ActivityLevel | null = null;
    if (missing.size === 0 && hourly.length >= SUSTAINED_HOURS) {
      let best = 1;
      for (let i = 0; i + SUSTAINED_HOURS <= hourly.length; i++) {
        let held = 4;
        for (let k = 0; k < SUSTAINED_HOURS; k++) {
          const reading = hourly[i + k].reading;
          held = Math.min(held, reading.available ? reading.level : 1);
        }
        best = Math.max(best, held);
      }
      level = best as ActivityLevel;
    }
    return { level, missing: [...missing], hours: hourly, windows: windows(range) };
  }

  return { at, hours, windows, spans, highlights, day };
}

/** The clock hour containing `t`, if it is inside the range. */
export function hourContaining(hours: readonly ActivityHour[], t: number): ActivityHour | null {
  return hours.find((h) => contains(h, t)) ?? null;
}

export function describeMissing(missing: readonly MissingInput[]): string {
  const names = missing.map((m) => MISSING_LABELS[m]);
  if (names.length === 0) return "";
  return names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

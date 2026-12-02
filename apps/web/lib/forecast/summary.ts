import { levelText, unavailableText } from "@/lib/activity/describe";
import {
  ACTIVITY_LABELS,
  hourContaining,
  type ActivityLevel,
  type ActivityModel,
  type ActivityWindow,
  type MissingInput,
} from "@/lib/activity/engine";
import { compassPoint } from "@/lib/format/direction";
import { WEATHER_LABELS } from "@/lib/format/labels";
import {
  addDays,
  formatLocalDateLabel,
  formatTime,
  formatTimeRange,
  localDateOf,
  type TimeFormat,
} from "@/lib/format/time";
import {
  formatHeight,
  formatPercent,
  formatTemperature,
  formatWind,
  type HeightUnit,
  type TemperatureUnit,
  type WindUnit,
} from "@/lib/format/units";
import type { DailyWeather, LocalDate, TideData, TideEvent, WeatherCondition, WeatherData } from "@/lib/types";

import { eventsInRange, hourAt, nextTideEvent, tideHeightAt, tideTrendAt, type TimeRange } from "./day";

export interface SummaryContext {
  timeZone: string;
  date: LocalDate;
  /** The selected local day. */
  range: TimeRange;
  isToday: boolean;
  now: number;
  timeFormat: TimeFormat;
  heightUnit: HeightUnit;
  windUnit: WindUnit;
  temperatureUnit: TemperatureUnit;
}

export interface SummaryCell {
  id: string;
  label: string;
  value: string;
  detail: string | null;
  condition?: WeatherCondition;
  /** Cells that show the fish rating instead of a plain value. Level is null when it cannot be computed. */
  rating?: { level: ActivityLevel | null; missing: MissingInput[] };
  /** Full text for cells whose value or detail may be cut off. */
  title?: string;
  /** A longer value, such as two tide times, set a size smaller so it fits. */
  compact?: boolean;
  /** A second line of context under the detail. */
  note?: string | null;
  /** Direction of the tide, for the tide-now cell. */
  trend?: "rising" | "falling";
}

function dayEventsCell(
  id: string,
  label: string,
  type: TideEvent["type"],
  data: TideData,
  ctx: SummaryContext,
): SummaryCell {
  const events = eventsInRange(data.events, ctx.range).filter((e) => e.type === type);
  if (events.length === 0) return { id, label, value: "—", detail: `No ${type} tide this day` };
  const value = events.map((e) => formatTime(e.time, ctx.timeZone, ctx.timeFormat)).join(", ");
  const detail = events.map((e) => formatHeight(e.heightM, ctx.heightUnit)).join(", ");
  return { id, label, value, detail, compact: events.length > 1, title: `${value} · ${detail}` };
}

/** High and low tides for the selected day, with their heights. Tidal range lives in the Tides section. */
export function tideCells(data: TideData, ctx: SummaryContext): SummaryCell[] {
  return [dayEventsCell("high", "High tides", "high", data, ctx), dayEventsCell("low", "Low tides", "low", data, ctx)];
}

/** Today's tide-now figure; other days show the day's range instead. */
function tideNowCell(data: TideData, ctx: SummaryContext): SummaryCell {
  if (ctx.isToday) {
    const height = tideHeightAt(data.curve, ctx.now);
    const trend = tideTrendAt(data.events, ctx.now);
    if (height === null) return { id: "tide-now", label: "Predicted tide now", value: "—", detail: null };
    return {
      id: "tide-now",
      label: "Predicted tide now",
      value: formatHeight(height, ctx.heightUnit),
      detail: trend === "rising" ? "Rising" : trend === "falling" ? "Falling" : null,
      ...(trend ? { trend } : {}),
    };
  }
  const heights = eventsInRange(data.events, ctx.range).map((e) => e.heightM);
  if (heights.length === 0) return { id: "tide-now", label: "Tidal range", value: "—", detail: null };
  const low = Math.min(...heights);
  const high = Math.max(...heights);
  return {
    id: "tide-now",
    label: "Tidal range",
    value: formatHeight(high - low, ctx.heightUnit),
    detail: `${formatHeight(low, ctx.heightUnit)} to ${formatHeight(high, ctx.heightUnit)}`,
  };
}

/** The next high or low on today, with "tomorrow" when it falls after midnight. */
function nextTideCell(type: TideEvent["type"], data: TideData, ctx: SummaryContext): SummaryCell {
  const id = `next-${type}`;
  const label = `Next ${type}`;
  const event = nextTideEvent(data.events, ctx.now, type);
  if (!event) return { id, label, value: "—", detail: "No later tide predicted" };
  const time = Date.parse(event.time);
  const later = time >= ctx.range.end;
  return {
    id,
    label,
    value: formatTime(time, ctx.timeZone, ctx.timeFormat),
    detail: [formatHeight(event.heightM, ctx.heightUnit), later ? "tomorrow" : null].filter(Boolean).join(" · "),
  };
}

/**
 * The tide figures that open the overview. Today: the height right now and the next high and low.
 * Other days: the day's range and every high and low.
 */
export function tideOverviewCells(data: TideData, ctx: SummaryContext): SummaryCell[] {
  if (!ctx.isToday) return [tideNowCell(data, ctx), ...tideCells(data, ctx)];
  return [tideNowCell(data, ctx), nextTideCell("high", data, ctx), nextTideCell("low", data, ctx)];
}

/**
 * The day's fishing outlook as a fish count. On today a second line says how the rating stands this hour.
 * The best times have their own cell, so they are not repeated here.
 */
export function outlookCell(model: ActivityModel, ctx: SummaryContext): SummaryCell {
  const day = model.day(ctx.range);
  const label = ctx.isToday ? "Today's fishing outlook" : "Fishing outlook";
  if (day.level === null) {
    return {
      id: "outlook",
      label,
      value: "Unavailable",
      detail: unavailableText(day.missing),
      rating: { level: null, missing: day.missing },
    };
  }
  const current = ctx.isToday ? hourContaining(day.hours, ctx.now)?.reading : undefined;
  return {
    id: "outlook",
    label,
    value: `${ACTIVITY_LABELS[day.level]} activity`,
    detail: `${day.level}/4 for the day`,
    note: current?.available ? `Now: ${levelText(current.level)}` : null,
    title: `${levelText(day.level)} for the day`,
    rating: { level: day.level, missing: [] },
  };
}

/** What lines up inside a window, from the hour at the middle of its first Peak (or of the window). */
function windowReasons(model: ActivityModel, w: ActivityWindow): string | null {
  const span = w.peaks[0] ?? w;
  const reading = model.at((span.start + span.end) / 2);
  if (!reading.available) return null;
  const { tide, light, solunar } = reading.factors;
  const parts = [
    tide ? "moving tide" : null,
    light ? `${light.kind} light` : null,
    solunar ? `${solunar.type} solunar period` : null,
  ].filter((p): p is string => p !== null);
  if (parts.length === 0) return null;
  const text = parts.join(", ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** How far past the selected day the next favorable window is looked for. */
const LOOKAHEAD_DAYS = 2;
const DAY_MS = 86_400_000;

/** The first High or Peak window still ahead or under way, with the ones after it, looking into the coming days. */
function upcomingWindows(model: ActivityModel, ctx: SummaryContext): ActivityWindow[] {
  const horizon = { start: ctx.range.start, end: ctx.range.end + LOOKAHEAD_DAYS * DAY_MS };
  return model.windows(horizon).filter((w) => w.end > ctx.now);
}

function peakText(w: ActivityWindow, fmt: (s: { start: number; end: number }) => string): string {
  if (w.peaks.length === 0) return "High activity (3/4) throughout";
  const wholeIsPeak = w.peaks.length === 1 && w.peaks[0].start === w.start && w.peaks[0].end === w.end;
  return wholeIsPeak ? "Peak activity (4/4) throughout" : `Peak ${w.peaks.map(fmt).join(", ")}`;
}

/**
 * The next favorable window on today, looking into the next days when nothing is left, so the answer is never a
 * dead end. Another day shows its date. A window that has started says when it ends. Other days: the day's best.
 */
export function nextWindowCell(model: ActivityModel, ctx: SummaryContext): SummaryCell {
  if (!ctx.isToday) return bestTimesCell(model, ctx);
  const fmt = (w: { start: number; end: number }) => formatTimeRange(w.start, w.end, ctx.timeZone, ctx.timeFormat);
  const list = upcomingWindows(model, ctx);
  const first = list[0];
  if (!first) {
    const { missing } = model.day(ctx.range);
    return missing.length > 0
      ? { id: "next-window", label: "Next favorable window", value: "Unavailable", detail: unavailableText(missing) }
      : {
          id: "next-window",
          label: "Next favorable window",
          value: "None soon",
          detail: `Nothing rated High or Peak in the next ${LOOKAHEAD_DAYS + 1} days`,
        };
  }

  const underway = first.start <= ctx.now;
  const startDate = localDateOf(first.start, ctx.timeZone);
  const endDate = localDateOf(first.end, ctx.timeZone);
  const dayLabel =
    startDate === ctx.date ? null : startDate === addDays(ctx.date, 1) ? "Tomorrow" : formatLocalDateLabel(startDate, "short");
  const dateText = startDate === ctx.date ? null : formatLocalDateLabel(startDate, "short");
  const sameDay = list.slice(1).filter((w) => localDateOf(w.start, ctx.timeZone) === startDate);
  const later = sameDay.length > 0 ? `Then ${sameDay.slice(0, 2).map(fmt).join(", ")}` : null;

  const value = underway
    ? `Until ${formatTime(first.end, ctx.timeZone, ctx.timeFormat)}${endDate === ctx.date ? "" : " tomorrow"}`
    : [dayLabel, fmt(first)].filter(Boolean).join(" ");
  const detail = [underway ? "Under way now" : dateText && dayLabel === "Tomorrow" ? dateText : null, peakText(first, fmt)]
    .filter(Boolean)
    .join(" · ");
  return {
    id: "next-window",
    label: underway ? "Favorable window now" : "Next favorable window",
    value,
    detail,
    note: later,
    title: [value, detail, later, windowReasons(model, first)].filter(Boolean).join(" · "),
  };
}

/** Exact favorable windows: primary first, with secondary windows noted. Today lists only what is still ahead. */
export function bestTimesCell(model: ActivityModel, ctx: SummaryContext): SummaryCell {
  const day = model.day(ctx.range);
  const upcoming = (w: ActivityWindow) => !ctx.isToday || w.end > ctx.now;
  const windows = day.windows.filter(upcoming);
  const fmt = (w: { start: number; end: number }) => formatTimeRange(w.start, w.end, ctx.timeZone, ctx.timeFormat);
  const base = { id: "best-times", label: "Best fishing windows" };

  // Nothing left on today: say when the next window is rather than stopping at "none"
  if (ctx.isToday && windows.length === 0 && day.missing.length === 0) {
    const next = nextWindowCell(model, ctx);
    if (next.value !== "None soon") return { ...next, id: base.id };
  }

  if (day.windows.length === 0) {
    return day.missing.length > 0
      ? { ...base, value: "Unavailable", detail: unavailableText(day.missing) }
      : { ...base, value: "None", detail: "Nothing rated High or Peak" };
  }
  if (windows.length === 0) return { ...base, value: "None left today", detail: null };

  const primary = windows.filter((w) => w.kind === "primary");
  const secondary = windows.filter((w) => w.kind === "secondary");
  const lead = primary[0] ?? secondary[0];
  const more = primary.slice(1);
  const rest = lead.kind === "primary" ? secondary : secondary.slice(1);
  const wholeIsPeak = lead.peaks.length === 1 && lead.peaks[0].start === lead.start && lead.peaks[0].end === lead.end;
  const parts = [
    // Say which kind of window this is: High on its own is not Peak
    lead.peaks.length === 0 ? "High activity (3/4)" : wholeIsPeak ? "Peak activity (4/4)" : null,
    lead.peaks.length > 0 && !wholeIsPeak ? `Peak ${lead.peaks.map(fmt).join(", ")}` : null,
    more.length > 0 ? `and ${more.map(fmt).join(", ")}` : null,
    rest.length > 0 ? `also ${rest.map(fmt).join(", ")}` : null,
  ];
  const detail = parts.filter(Boolean).join(" · ") || null;
  const note = windowReasons(model, lead);
  return {
    ...base,
    value: fmt(lead),
    detail,
    note,
    title: [fmt(lead), detail, note].filter(Boolean).join(" · "),
  };
}

/** Wind with its compass point, or just the speed when the direction is not known. */
function windText(ms: number | null, fromDeg: number | null, ctx: SummaryContext): string {
  const speed = formatWind(ms, ctx.windUnit);
  return ms === null || fromDeg === null ? speed : `${speed} ${compassPoint(fromDeg)}`;
}

function windCell(day: DailyWeather | undefined, ctx: SummaryContext): SummaryCell {
  if (!day) {
    // No summary for the day: too few hours were measured or forecast to state a peak honestly
    return { id: "wind", label: "Peak wind", value: "—", detail: "Too few hours reported to summarize" };
  }
  const gusts = day.windGustMaxMs === null ? null : `gusts ${formatWind(day.windGustMaxMs, ctx.windUnit)}`;
  const value = windText(day.windSpeedMaxMs, day.prevailingWindFromDeg, ctx);

  // Hours already measured and hours still forecast keep their own maximums; they are not blended
  if (day.basis === "combined" && day.observed && day.forecast) {
    // A non-breaking space keeps a speed and its unit together when the line wraps
    const observed = formatWind(day.observed.windSpeedMaxMs, ctx.windUnit).replace(" ", "\u00a0");
    const forecast = formatWind(day.forecast.windSpeedMaxMs, ctx.windUnit).replace(" ", "\u00a0");
    const detail = `Observed ${observed} · forecast ${forecast}`;
    return { id: "wind", label: "Peak wind", value, detail, title: [detail, gusts].filter(Boolean).join(" · ") };
  }
  const detail = [ctx.isToday && day.coverage.kind === "remaining" ? "Rest of today" : null, gusts]
    .filter(Boolean)
    .join(" · ")
    .replace(/^./, (c) => c.toUpperCase());
  return { id: "wind", label: "Peak wind", value, detail: detail || null };
}

function weatherDetail(condition: WeatherCondition | null, precipProbability: number | null, observed: boolean): string | null {
  return [
    condition ? WEATHER_LABELS[condition] : null,
    // A station reports no chance of precipitation, so an observed hour has none to show
    observed ? null : `precip ${formatPercent(precipProbability)}`,
  ]
    .filter(Boolean)
    .join(" · ") || null;
}

export function weatherCells(data: WeatherData, ctx: SummaryContext): SummaryCell[] {
  const day = data.daily.find((d) => d.date === ctx.date);
  const hour = ctx.isToday ? hourAt(data.hourly, ctx.now) : null;
  const wind = windCell(day, ctx);

  if (ctx.isToday && hour) {
    return [
      wind,
      {
        id: "weather",
        label: "Weather now",
        value: formatTemperature(hour.temperatureC, ctx.temperatureUnit),
        detail: weatherDetail(hour.condition, hour.precipProbability, hour.basis === "observed"),
        ...(hour.condition ? { condition: hour.condition } : {}),
      },
    ];
  }
  if (!day) return [wind, { id: "weather", label: "Weather", value: "—", detail: null }];
  return [
    wind,
    {
      id: "weather",
      label: "Weather",
      value: `${formatTemperature(day.highC, ctx.temperatureUnit)} / ${formatTemperature(day.lowC, ctx.temperatureUnit)}`,
      detail: weatherDetail(day.condition, day.precipProbabilityMax, false),
      ...(day.condition ? { condition: day.condition } : {}),
    },
  ];
}

/**
 * One cell for the weather and the wind as they are now: the temperature and sky, with the wind beneath. For
 * another day it is the day's range and sky, with that day's peak wind. A wind the source did not report is
 * said to be unreported, never shown as calm.
 */
export function conditionsNowCell(data: WeatherData, ctx: SummaryContext): SummaryCell {
  const [wind, weather] = weatherCells(data, ctx);
  const hour = ctx.isToday ? hourAt(data.hourly, ctx.now) : null;
  const base = { ...weather, id: "conditions", label: ctx.isToday && hour ? "Conditions now" : "Weather and wind" };
  if (hour) {
    const gusts = hour.windGustMs === null ? null : `gusts ${formatWind(hour.windGustMs, ctx.windUnit)}`;
    const source = hour.basis === "observed" ? "measured" : "forecast";
    const note =
      hour.windSpeedMs === null
        ? "Wind not reported this hour"
        : [`Wind ${windText(hour.windSpeedMs, hour.windFromDeg, ctx)}`, gusts].filter(Boolean).join(", ") + ` · ${source}`;
    return { ...base, note };
  }
  return { ...base, note: wind.value === "—" ? null : `Peak wind ${wind.value}` };
}

/** The day's high and low with the sky for the day and the best chance of rain. Today only; other days lead with it. */
export function dayRangeCell(data: WeatherData, ctx: SummaryContext): SummaryCell | null {
  const day = data.daily.find((d) => d.date === ctx.date);
  if (!ctx.isToday || !day) return null;
  return {
    id: "day-range",
    label: "Today's high and low",
    value: `${formatTemperature(day.highC, ctx.temperatureUnit)} / ${formatTemperature(day.lowC, ctx.temperatureUnit)}`,
    detail: weatherDetail(day.condition, day.precipProbabilityMax, false),
    ...(day.condition ? { condition: day.condition } : {}),
  };
}

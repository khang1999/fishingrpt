import { compassPoint } from "@/lib/format/direction";
import { WEATHER_LABELS } from "@/lib/format/labels";
import {
  formatLocalDateLabel,
  formatRelative,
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
import type {
  AstronomyData,
  LocalDate,
  TideData,
  TideEvent,
  WeatherCondition,
  WeatherData,
} from "@/lib/types";

import {
  currentOrNextPeriod,
  eventsInRange,
  hourAt,
  periodsInRange,
  tideHeightAt,
  tideTrendAt,
  type TimeRange,
} from "./day";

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
}

function eventTime(e: TideEvent, ctx: SummaryContext): string {
  const time = formatTime(e.time, ctx.timeZone, ctx.timeFormat);
  const day = localDateOf(e.time, ctx.timeZone);
  return day === ctx.date ? time : `${formatLocalDateLabel(day, "weekday")} ${time}`;
}

function nextEventCell(
  id: string,
  label: string,
  type: TideEvent["type"],
  data: TideData,
  ctx: SummaryContext,
): SummaryCell {
  const next = data.events.find((e) => e.type === type && Date.parse(e.time) > ctx.now);
  if (!next) return { id, label, value: "—", detail: "Not in forecast" };
  return {
    id,
    label,
    value: eventTime(next, ctx),
    detail: `${formatHeight(next.heightM, ctx.heightUnit)} · ${formatRelative(ctx.now, Date.parse(next.time))}`,
  };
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
  return {
    id,
    label,
    value: events.map((e) => formatTime(e.time, ctx.timeZone, ctx.timeFormat)).join(", "),
    detail: events.map((e) => formatHeight(e.heightM, ctx.heightUnit)).join(", "),
  };
}

export function tideCells(data: TideData, ctx: SummaryContext): SummaryCell[] {
  if (!ctx.isToday) {
    const events = eventsInRange(data.events, ctx.range);
    const heights = events.map((e) => e.heightM);
    const range =
      heights.length >= 2
        ? {
            value: formatHeight(Math.max(...heights) - Math.min(...heights), ctx.heightUnit),
            detail: `${formatHeight(Math.min(...heights), ctx.heightUnit)} to ${formatHeight(Math.max(...heights), ctx.heightUnit)}`,
          }
        : { value: "—", detail: null };
    return [
      dayEventsCell("high", "High tides", "high", data, ctx),
      dayEventsCell("low", "Low tides", "low", data, ctx),
      { id: "trend", label: "Tidal range", ...range },
    ];
  }

  const trend = tideTrendAt(data.events, ctx.now);
  const height = tideHeightAt(data.curve, ctx.now);
  return [
    nextEventCell("high", "Next high tide", "high", data, ctx),
    nextEventCell("low", "Next low tide", "low", data, ctx),
    {
      id: "trend",
      label: "Tide now",
      value: trend === "rising" ? "Rising" : trend === "falling" ? "Falling" : "—",
      detail: height === null ? null : formatHeight(height, ctx.heightUnit),
    },
  ];
}

export function periodCell(data: AstronomyData, ctx: SummaryContext): SummaryCell {
  const fmt = (p: { start: string; end: string }) =>
    formatTimeRange(p.start, p.end, ctx.timeZone, ctx.timeFormat);

  if (!ctx.isToday) {
    const majors = periodsInRange(data.solunar, ctx.range).filter((p) => p.type === "major");
    if (majors.length === 0) return { id: "major", label: "Major periods", value: "—", detail: null };
    return {
      id: "major",
      label: "Major periods",
      value: fmt(majors[0]),
      detail: majors.length > 1 ? `and ${majors.slice(1).map(fmt).join(", ")}` : null,
    };
  }

  const next = currentOrNextPeriod(data.solunar, ctx.now, "major");
  if (!next) return { id: "major", label: "Next major period", value: "—", detail: null };
  const start = Date.parse(next.start);
  const inProgress = start <= ctx.now;
  const day = localDateOf(next.start, ctx.timeZone);
  const dayPrefix = day === ctx.date ? "" : `${formatLocalDateLabel(day, "weekday")} `;
  return {
    id: "major",
    label: inProgress ? "Major period now" : "Next major period",
    value: `${dayPrefix}${fmt(next)}`,
    detail: inProgress
      ? `Ends ${formatRelative(ctx.now, Date.parse(next.end))}`
      : `Starts ${formatRelative(ctx.now, start)}`,
  };
}

export function weatherCells(data: WeatherData, ctx: SummaryContext): SummaryCell[] {
  if (!ctx.isToday) {
    const day = data.daily.find((d) => d.date === ctx.date);
    if (!day) {
      return [
        { id: "wind", label: "Wind", value: "—", detail: null },
        { id: "weather", label: "Weather", value: "—", detail: null },
      ];
    }
    return [
      {
        id: "wind",
        label: "Peak wind",
        value: `${formatWind(day.windSpeedMaxMs, ctx.windUnit)} ${compassPoint(day.prevailingWindFromDeg)}`,
        detail: day.windGustMaxMs === null ? null : `Gusts ${formatWind(day.windGustMaxMs, ctx.windUnit)}`,
      },
      {
        id: "weather",
        label: "Weather",
        value: `${formatTemperature(day.highC, ctx.temperatureUnit)} / ${formatTemperature(day.lowC, ctx.temperatureUnit)}`,
        detail: `${WEATHER_LABELS[day.condition]} · precip ${formatPercent(day.precipProbabilityMax)}`,
        condition: day.condition,
      },
    ];
  }

  const hour = hourAt(data.hourly, ctx.now);
  if (!hour) {
    return [
      { id: "wind", label: "Wind now", value: "—", detail: null },
      { id: "weather", label: "Weather now", value: "—", detail: null },
    ];
  }
  return [
    {
      id: "wind",
      label: "Wind now",
      value: `${formatWind(hour.windSpeedMs, ctx.windUnit)} ${compassPoint(hour.windFromDeg)}`,
      detail: hour.windGustMs === null ? null : `Gusts ${formatWind(hour.windGustMs, ctx.windUnit)}`,
    },
    {
      id: "weather",
      label: "Weather now",
      value: formatTemperature(hour.temperatureC, ctx.temperatureUnit),
      detail: `${WEATHER_LABELS[hour.condition]} · precip ${formatPercent(hour.precipProbability)}`,
      condition: hour.condition,
    },
  ];
}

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
import { formatTime, formatTimeRange, type TimeFormat } from "@/lib/format/time";
import {
  formatHeight,
  formatPercent,
  formatTemperature,
  formatWind,
  type HeightUnit,
  type TemperatureUnit,
  type WindUnit,
} from "@/lib/format/units";
import type { LocalDate, TideData, TideEvent, WeatherCondition, WeatherData } from "@/lib/types";

import { eventsInRange, hourAt, type TimeRange } from "./day";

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

/** The fish rating: right now on today, the whole day otherwise. */
export function activityCell(model: ActivityModel, ctx: SummaryContext): SummaryCell {
  const day = model.day(ctx.range);
  if (!ctx.isToday) {
    return {
      id: "activity",
      label: "Fishing activity",
      value: day.level === null ? "Unavailable" : ACTIVITY_LABELS[day.level],
      detail: day.level === null ? unavailableText(day.missing) : `${day.level}/4 for the day`,
      rating: { level: day.level, missing: day.missing },
    };
  }
  const current = hourContaining(day.hours, ctx.now);
  const reading = current?.reading;
  const level = reading?.available ? reading.level : null;
  const missing = reading && !reading.available ? reading.missing : [];
  return {
    id: "activity",
    label: "Fishing activity now",
    value: level === null ? "Unavailable" : ACTIVITY_LABELS[level],
    detail:
      level === null
        ? unavailableText(missing)
        : day.level === null
          ? null
          : `Today overall: ${levelText(day.level)}`,
    rating: { level, missing },
  };
}

/** Exact favorable windows: primary first, with secondary windows noted. Today lists only what is still ahead. */
export function bestTimesCell(model: ActivityModel, ctx: SummaryContext): SummaryCell {
  const day = model.day(ctx.range);
  const upcoming = (w: ActivityWindow) => !ctx.isToday || w.end > ctx.now;
  const windows = day.windows.filter(upcoming);
  const fmt = (w: { start: number; end: number }) => formatTimeRange(w.start, w.end, ctx.timeZone, ctx.timeFormat);
  const base = { id: "best-times", label: "Best fishing times" };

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
    lead.peaks.length > 0 && !wholeIsPeak ? `Peak ${lead.peaks.map(fmt).join(", ")}` : null,
    more.length > 0 ? `and ${more.map(fmt).join(", ")}` : null,
    rest.length > 0 ? `also ${rest.map(fmt).join(", ")}` : null,
  ];
  const detail = parts.filter(Boolean).join(" · ") || null;
  return { ...base, value: fmt(lead), detail, title: [fmt(lead), detail].filter(Boolean).join(" · ") };
}

export function weatherCells(data: WeatherData, ctx: SummaryContext): SummaryCell[] {
  const day = data.daily.find((d) => d.date === ctx.date);
  const hour = ctx.isToday ? hourAt(data.hourly, ctx.now) : null;

  const wind: SummaryCell = day
    ? {
        id: "wind",
        label: "Peak wind",
        value: `${formatWind(day.windSpeedMaxMs, ctx.windUnit)} ${compassPoint(day.prevailingWindFromDeg)}`,
        detail: [
          ctx.isToday ? "Rest of today" : null,
          day.windGustMaxMs === null ? null : `gusts ${formatWind(day.windGustMaxMs, ctx.windUnit)}`,
        ]
          .filter(Boolean)
          .join(" · ")
          .replace(/^./, (c) => c.toUpperCase()) || null,
      }
    : { id: "wind", label: "Peak wind", value: "—", detail: null };

  if (ctx.isToday && hour) {
    return [
      wind,
      {
        id: "weather",
        label: "Weather now",
        value: formatTemperature(hour.temperatureC, ctx.temperatureUnit),
        detail: `${WEATHER_LABELS[hour.condition]} · precip ${formatPercent(hour.precipProbability)}`,
        condition: hour.condition,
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
      detail: `${WEATHER_LABELS[day.condition]} · precip ${formatPercent(day.precipProbabilityMax)}`,
      condition: day.condition,
    },
  ];
}

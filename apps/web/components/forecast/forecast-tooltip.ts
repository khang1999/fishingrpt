import { compassPoint } from "@/lib/format/direction";
import { SOLUNAR_EVENT_LABELS, WEATHER_LABELS } from "@/lib/format/labels";
import { formatTime, formatTimeRange, type TimeFormat } from "@/lib/format/time";
import {
  formatHeight,
  formatPercent,
  formatTemperature,
  formatWind,
  DASH,
  type HeightUnit,
  type TemperatureUnit,
  type WindUnit,
} from "@/lib/format/units";
import { readingText } from "@/lib/activity/describe";
import type { ActivityModel } from "@/lib/activity/engine";
import { hourAt, tideHeightAt, tideTrendAt, type TidalWindow, type TimeRange } from "@/lib/forecast/day";
import type { AstronomyData, HourlyWeather, TideData, WeatherData } from "@/lib/types";

import type { ChartColors } from "./chart-theme";

const HOUR_MS = 3_600_000;

export interface TooltipInput {
  at: number;
  timeZone: string;
  timeFormat: TimeFormat;
  heightUnit: HeightUnit;
  windUnit: WindUnit;
  temperatureUnit: TemperatureUnit;
  windowHours: number;
  tides: TideData | null;
  windows: TidalWindow[];
  astronomy: AstronomyData | null;
  weather: WeatherData | null;
  /** The day shown, so an instant maps to the clock hour whose rating the activity lane draws. */
  range: TimeRange;
  /** Null when tide or astronomy data is missing. The row then says why. */
  activity: ActivityModel | null;
  colors: ChartColors;
  /** Muted line under the rows, e.g. how to pin. */
  hint?: string;
}

/** Where an hour's wind and weather came from. */
export function hourSource(hour: HourlyWeather, timeZone: string, timeFormat: TimeFormat): string {
  if (hour.basis === "forecast") return "forecast";
  const report = hour.observation;
  return report
    ? `observed at ${report.stationId}, reported ${formatTime(report.reportedAt, timeZone, timeFormat)}`
    : "observed";
}

export interface ConditionRow {
  /** Swatch color for the lane the row describes, if it has one. */
  color: string | null;
  text: string;
}

/** Measurements at one instant across every lane of the integrated forecast. */
export function conditionsAt(i: TooltipInput): ConditionRow[] {
  const tz = i.timeZone;
  const rows: ConditionRow[] = [];
  const row = (color: string | null, text: string) => rows.push({ color, text });

  if (i.tides) {
    const height = tideHeightAt(i.tides.curve, i.at);
    const trend = tideTrendAt(i.tides.events, i.at);
    if (height !== null) row(i.colors.tide, `Tide ${formatHeight(height, i.heightUnit)}${trend ? `, ${trend}` : ""}`);
    const win = i.windows.find((w) => i.at >= w.start && i.at < w.end);
    if (win) {
      row(
        null,
        `${win.type === "high" ? "High" : "Low"}-tide window (±${i.windowHours} h of ${formatTime(win.eventTime, tz, i.timeFormat)})`,
      );
    }
  }

  if (i.astronomy) {
    const period = i.astronomy.solunar.find((p) => i.at >= Date.parse(p.start) && i.at < Date.parse(p.end));
    if (period) {
      const major = period.type === "major";
      row(
        major ? i.colors.solunarMajor : i.colors.solunarMinor,
        `${major ? "Major" : "Minor"} period ${formatTimeRange(period.start, period.end, tz, i.timeFormat)} · ${SOLUNAR_EVENT_LABELS[period.event].toLowerCase()}`,
      );
    }
  }

  // The rating is per clock hour, taken at the middle of the hour, exactly as the activity lane draws it
  const slot = i.range.start + Math.floor((i.at - i.range.start) / HOUR_MS) * HOUR_MS;
  if (i.activity) {
    row(i.colors.accent, `Fishing activity ${readingText(i.activity.at(slot + HOUR_MS / 2)).replace(/^Unavailable/, "unavailable")}`);
  } else {
    row(null, "Fishing activity unavailable: needs tide predictions and fishing periods");
  }

  if (i.weather) {
    const hour = hourAt(i.weather.hourly, i.at);
    if (hour) {
      // A value the source did not supply is a dash; nothing is carried over from the other source
      const from = hour.windFromDeg === null ? "" : ` from ${compassPoint(hour.windFromDeg)}`;
      row(
        i.colors.wind,
        `Wind ${formatWind(hour.windSpeedMs, i.windUnit)}${from}, gusts ${formatWind(hour.windGustMs, i.windUnit)}`,
      );
      const cloud = hour.cloudCover === null ? "" : `, cloud ${formatPercent(hour.cloudCover)}`;
      row(
        null,
        `${hour.condition ? WEATHER_LABELS[hour.condition] : DASH}, ${formatTemperature(hour.temperatureC, i.temperatureUnit)}, precip ${formatPercent(hour.precipProbability)}${cloud}`,
      );
      row(null, `Wind and weather: ${hourSource(hour, tz, i.timeFormat)}`);
    }
  }

  return rows;
}

function rowHtml({ color, text }: ConditionRow): string {
  const swatch = color
    ? `<span style="display:inline-block;width:8px;height:8px;border-radius:1px;background:${color};margin-right:6px"></span>`
    : `<span style="display:inline-block;width:14px"></span>`;
  return `<div style="display:flex;align-items:center;line-height:18px">${swatch}${text}</div>`;
}

export function forecastTooltip(i: TooltipInput): string {
  const heading = `<div style="font-weight:600;margin-bottom:4px;font-variant-numeric:tabular-nums">${formatTime(i.at, i.timeZone, i.timeFormat)}</div>`;
  return (
    heading +
    conditionsAt(i).map(rowHtml).join("") +
    (i.hint ? `<div style="margin-top:4px;color:${i.colors.inkMuted}">${i.hint}</div>` : "")
  );
}

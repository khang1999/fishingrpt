import { compassPoint } from "@/lib/format/direction";
import { SOLUNAR_EVENT_LABELS, WEATHER_LABELS } from "@/lib/format/labels";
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
import { hourAt, tideHeightAt, tideTrendAt, type TidalWindow } from "@/lib/forecast/day";
import type { AstronomyData, TideData, WeatherData } from "@/lib/types";

import type { ChartColors } from "./chart-theme";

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
  colors: ChartColors;
}

function row(color: string | null, text: string): string {
  const swatch = color
    ? `<span style="display:inline-block;width:8px;height:8px;border-radius:1px;background:${color};margin-right:6px"></span>`
    : `<span style="display:inline-block;width:14px"></span>`;
  return `<div style="display:flex;align-items:center;line-height:18px">${swatch}${text}</div>`;
}

/** Measurements at one instant across every lane of the integrated forecast. */
export function forecastTooltip(i: TooltipInput): string {
  const tz = i.timeZone;
  const rows: string[] = [
    `<div style="font-weight:600;margin-bottom:4px;font-variant-numeric:tabular-nums">${formatTime(i.at, tz, i.timeFormat)}</div>`,
  ];

  if (i.tides) {
    const height = tideHeightAt(i.tides.curve, i.at);
    const trend = tideTrendAt(i.tides.events, i.at);
    if (height !== null) {
      rows.push(row(i.colors.tide, `Tide ${formatHeight(height, i.heightUnit)}${trend ? `, ${trend}` : ""}`));
    }
    const win = i.windows.find((w) => i.at >= w.start && i.at < w.end);
    if (win) {
      rows.push(
        row(
          null,
          `${win.type === "high" ? "High" : "Low"}-tide window (±${i.windowHours} h of ${formatTime(win.eventTime, tz, i.timeFormat)})`,
        ),
      );
    }
  }

  if (i.astronomy) {
    const period = i.astronomy.solunar.find((p) => i.at >= Date.parse(p.start) && i.at < Date.parse(p.end));
    if (period) {
      const major = period.type === "major";
      rows.push(
        row(
          major ? i.colors.solunarMajor : i.colors.solunarMinor,
          `${major ? "Major" : "Minor"} period ${formatTimeRange(period.start, period.end, tz, i.timeFormat)} · ${SOLUNAR_EVENT_LABELS[period.event].toLowerCase()}`,
        ),
      );
    }
  }

  if (i.weather) {
    const hour = hourAt(i.weather.hourly, i.at);
    if (hour) {
      const gust = hour.windGustMs === null ? "" : `, gusts ${formatWind(hour.windGustMs, i.windUnit)}`;
      rows.push(
        row(
          i.colors.wind,
          `Wind ${formatWind(hour.windSpeedMs, i.windUnit)} from ${compassPoint(hour.windFromDeg)}${gust}`,
        ),
      );
      const cloud = hour.cloudCover === null ? "" : `, cloud ${formatPercent(hour.cloudCover)}`;
      rows.push(
        row(
          null,
          `${WEATHER_LABELS[hour.condition]}, ${formatTemperature(hour.temperatureC, i.temperatureUnit)}, precip ${formatPercent(hour.precipProbability)}${cloud}`,
        ),
      );
    }
  }

  return rows.join("");
}

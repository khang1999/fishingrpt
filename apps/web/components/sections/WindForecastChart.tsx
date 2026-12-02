"use client";

import { useEffect, useRef, useState } from "react";

import { hourSource } from "@/components/forecast/forecast-tooltip";
import { readChartColors, type ChartColors } from "@/components/forecast/chart-theme";
import { echarts } from "@/components/forecast/echarts";
import type { TimeRange } from "@/lib/forecast/day";
import { formatHourTick, formatTime, type TimeFormat } from "@/lib/format/time";
import { compassPoint } from "@/lib/format/direction";
import { WIND_UNIT_LABELS, convertWind, formatWind, type WindUnit } from "@/lib/format/units";
import type { HourBasis, HourlyWeather } from "@/lib/types";

import { WIND_CHART_GUTTER, WIND_CHART_HEIGHT } from "./wind-layout";

export interface WindForecastChartProps {
  hours: HourlyWeather[];
  range: TimeRange;
  now: number | null;
  timeZone: string;
  windUnit: WindUnit;
  timeFormat: TimeFormat;
  appearance: string;
}

/** Sustained wind as a solid line and gusts as a dashed line on one hourly axis. */
export default function WindForecastChart(props: WindForecastChartProps) {
  const ref = useRef<HTMLDivElement>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);
  const [colors, setColors] = useState<ChartColors | null>(null);

  useEffect(() => setColors(readChartColors()), [props.appearance]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const chart = echarts.init(el, null, { renderer: "svg" });
    chartRef.current = chart;
    const observer = new ResizeObserver(() => chart.resize());
    observer.observe(el);
    return () => {
      observer.disconnect();
      chart.dispose();
      chartRef.current = null;
    };
  }, []);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !colors) return;
    const { hours, range, timeZone: tz, windUnit: unit, timeFormat } = props;
    const converted = (ms: number | null) => (ms === null ? null : convertWind(ms, unit));
    // Measured hours are drawn solid and forecast hours dashed, but only on a day that has both
    const mixed = hours.some((h) => h.basis === "observed");
    const pick = (basis: HourBasis | null, read: (h: HourlyWeather) => number | null) =>
      hours.map((h) => [Date.parse(h.time), basis === null || h.basis === basis ? converted(read(h)) : null]);
    const speed = (h: HourlyWeather) => h.windSpeedMs;
    const gust = (h: HourlyWeather) => h.windGustMs;
    const nowLine =
      props.now !== null && props.now >= range.start && props.now < range.end
        ? {
            silent: true,
            symbol: "none",
            lineStyle: { color: colors.ink, width: 1, type: "solid" },
            label: { formatter: "Now", position: "end", color: colors.ink, fontSize: 11 },
            data: [{ xAxis: props.now }],
          }
        : undefined;
    const line = (name: string, data: (number | null)[][], width: number, type: "solid" | number[], opacity = 1) => ({
      name,
      type: "line",
      data,
      showSymbol: false,
      connectNulls: false,
      lineStyle: { color: colors.wind, width, type, opacity },
      itemStyle: { color: colors.wind },
    });
    const series = mixed
      ? [
          { ...line("Sustained, measured", pick("observed", speed), 2, "solid"), markLine: nowLine },
          line("Sustained, forecast", pick("forecast", speed), 2, [6, 3]),
          line("Gusts, measured", pick("observed", gust), 1.5, "solid", 0.6),
          line("Gusts, forecast", pick("forecast", gust), 1.5, [2, 3], 0.85),
        ]
      : [
          { ...line("Sustained", pick(null, speed), 2, "solid"), markLine: nowLine },
          line("Gusts", pick(null, gust), 1.5, [4, 3], 0.85),
        ];
    const max = Math.max(
      5,
      ...hours.flatMap((h) => [converted(h.windSpeedMs) ?? 0, converted(h.windGustMs) ?? 0]),
    );
    chart.setOption(
      {
        animation: false,
        textStyle: { fontFamily: "var(--font-plex-sans), ui-sans-serif, system-ui, sans-serif" },
        grid: { left: WIND_CHART_GUTTER.left, right: WIND_CHART_GUTTER.right, top: 22, bottom: 24 },
        xAxis: {
          type: "value",
          min: range.start,
          max: range.end,
          interval: 3 * 3_600_000,
          axisLine: { lineStyle: { color: colors.rule } },
          axisTick: { show: false },
          splitLine: { show: true, lineStyle: { color: colors.rule } },
          axisLabel: {
            color: colors.inkMuted,
            fontSize: 11,
            showMaxLabel: false,
            formatter: (v: number) => formatHourTick(v, tz, timeFormat),
          },
        },
        yAxis: {
          type: "value",
          min: 0,
          max: Math.ceil(max / 5) * 5,
          splitNumber: 4,
          name: WIND_UNIT_LABELS[unit],
          nameTextStyle: { color: colors.inkMuted, fontSize: 11, align: "right" },
          axisLabel: { color: colors.inkMuted, fontSize: 11 },
          splitLine: { lineStyle: { color: colors.rule } },
        },
        tooltip: {
          trigger: "axis",
          axisPointer: { type: "line", lineStyle: { color: colors.inkMuted } },
          backgroundColor: colors.surface,
          borderColor: colors.ruleStrong,
          borderWidth: 1,
          padding: [6, 10],
          textStyle: { color: colors.ink, fontSize: 12 },
          extraCssText: "box-shadow:none;border-radius:4px;",
          formatter: (params: { dataIndex: number }[]) => {
            const h = hours[params[0]?.dataIndex ?? -1];
            if (!h) return "";
            const from = h.windFromDeg === null ? "" : ` from ${compassPoint(h.windFromDeg)}`;
            return [
              `<div style="font-weight:600">${formatTime(h.time, tz, timeFormat)}</div>`,
              `<div>Sustained ${formatWind(h.windSpeedMs, unit)}${from}</div>`,
              `<div>Gusts ${formatWind(h.windGustMs, unit)}</div>`,
              `<div style="color:${colors.inkMuted}">${hourSource(h, tz, timeFormat)}</div>`,
            ].join("");
          },
        },
        series,
      },
      { notMerge: true },
    );
  }, [props, colors]);

  return (
    <div ref={ref} role="img" aria-label={describe(props)} style={{ height: WIND_CHART_HEIGHT }} className="w-full" />
  );
}

function describe({ hours, windUnit, timeZone, timeFormat }: WindForecastChartProps): string {
  const withSpeed = hours.filter((h) => h.windSpeedMs !== null);
  if (withSpeed.length === 0) return "No hourly wind data for this day.";
  const speedOf = (h: HourlyWeather) => h.windSpeedMs ?? 0;
  const peak = withSpeed.reduce((a, h) => (speedOf(h) > speedOf(a) ? h : a));
  const gust = hours.reduce((a, h) => ((h.windGustMs ?? 0) > (a.windGustMs ?? 0) ? h : a));
  const measured = hours.some((h) => h.basis === "observed");
  const directions = withSpeed.filter((h) => h.windFromDeg !== null);
  const first = directions[0]?.windFromDeg;
  const last = directions[directions.length - 1]?.windFromDeg;
  return [
    `Hourly wind${measured ? ", measured so far and forecast after" : " forecast"}. Sustained wind peaks at ${formatWind(peak.windSpeedMs, windUnit)} around ${formatTime(peak.time, timeZone, timeFormat)}.`,
    gust.windGustMs === null ? "" : `Gusts reach ${formatWind(gust.windGustMs, windUnit)}.`,
    first == null || last == null ? "" : `Direction shifts from ${compassPoint(first)} to ${compassPoint(last)}.`,
  ]
    .filter(Boolean)
    .join(" ");
}

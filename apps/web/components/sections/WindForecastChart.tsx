"use client";

import { useEffect, useRef, useState } from "react";

import { readChartColors, type ChartColors } from "@/components/forecast/chart-theme";
import { echarts } from "@/components/forecast/echarts";
import type { TimeRange } from "@/lib/forecast/day";
import { formatHourTick, formatTime, type TimeFormat } from "@/lib/format/time";
import { compassPoint } from "@/lib/format/direction";
import { WIND_UNIT_LABELS, convertWind, formatWind, type WindUnit } from "@/lib/format/units";
import type { HourlyWeather } from "@/lib/types";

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
    const sustained = hours.map((h) => [Date.parse(h.time), convertWind(h.windSpeedMs, unit)]);
    const gusts = hours.map((h) => [
      Date.parse(h.time),
      h.windGustMs === null ? null : convertWind(h.windGustMs, unit),
    ]);
    const max = Math.max(5, ...gusts.map(([, v]) => v ?? 0), ...sustained.map(([, v]) => v ?? 0));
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
            return [
              `<div style="font-weight:600">${formatTime(h.time, tz, timeFormat)}</div>`,
              `<div>Sustained ${formatWind(h.windSpeedMs, unit)} from ${compassPoint(h.windFromDeg)}</div>`,
              h.windGustMs === null ? "" : `<div>Gusts ${formatWind(h.windGustMs, unit)}</div>`,
            ].join("");
          },
        },
        series: [
          {
            name: "Sustained",
            type: "line",
            data: sustained,
            showSymbol: false,
            lineStyle: { color: colors.wind, width: 2 },
            itemStyle: { color: colors.wind },
            markLine:
              props.now !== null && props.now >= range.start && props.now < range.end
                ? {
                    silent: true,
                    symbol: "none",
                    lineStyle: { color: colors.ink, width: 1, type: "solid" },
                    label: { formatter: "Now", position: "end", color: colors.ink, fontSize: 11 },
                    data: [{ xAxis: props.now }],
                  }
                : undefined,
          },
          {
            name: "Gusts",
            type: "line",
            data: gusts,
            showSymbol: false,
            connectNulls: false,
            lineStyle: { color: colors.wind, width: 1.5, type: [4, 3], opacity: 0.85 },
            itemStyle: { color: colors.wind },
          },
        ],
      },
      { notMerge: true },
    );
  }, [props, colors]);

  return (
    <div ref={ref} role="img" aria-label={describe(props)} style={{ height: WIND_CHART_HEIGHT }} className="w-full" />
  );
}

function describe({ hours, windUnit, timeZone, timeFormat }: WindForecastChartProps): string {
  if (hours.length === 0) return "No hourly wind forecast for this day.";
  const peak = hours.reduce((a, h) => (h.windSpeedMs > a.windSpeedMs ? h : a));
  const gust = hours.reduce((a, h) => ((h.windGustMs ?? 0) > (a.windGustMs ?? 0) ? h : a));
  return [
    `Hourly wind forecast. Sustained wind peaks at ${formatWind(peak.windSpeedMs, windUnit)} around ${formatTime(peak.time, timeZone, timeFormat)}.`,
    gust.windGustMs === null ? "" : `Gusts reach ${formatWind(gust.windGustMs, windUnit)}.`,
    `Direction shifts from ${compassPoint(hours[0].windFromDeg)} to ${compassPoint(hours[hours.length - 1].windFromDeg)}.`,
  ].join(" ");
}

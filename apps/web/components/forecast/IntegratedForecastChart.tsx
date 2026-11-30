"use client";

import { ArrowUp } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { SectionMessage } from "@/components/status/SectionMessage";
import { compassPoint } from "@/lib/format/direction";
import { formatHourTick, formatTime } from "@/lib/format/time";
import {
  convertHeight,
  formatHeightValue,
  formatPercent,
  formatTemperatureValue,
  formatWindValue,
  type HeightUnit,
  type TemperatureUnit,
  type WindUnit,
} from "@/lib/format/units";
import type { TimeFormat } from "@/lib/format/time";
import {
  astronomyFor,
  eventsInRange,
  hourlyInRange,
  isDaylight,
  periodsInRange,
  tideHeightAt,
  tideSeries,
  tidalWindows,
  type TimeRange,
} from "@/lib/forecast/day";
import { usableData, type DatasetState } from "@/lib/hooks/dataset-state";
import type { AstronomyData, LocalDate, TideData, WeatherData } from "@/lib/types";
import { cn } from "@/lib/utils";

import { echarts } from "./echarts";
import { CHART_HEIGHT, GUTTER_RIGHT, LANES, gutterLeft, hourStep, plotWidth, timeToX } from "./chart-layout";
import { readChartColors, readableOn, withAlpha, type ChartColors } from "./chart-theme";
import { forecastTooltip } from "./forecast-tooltip";
import { WeatherIcon } from "./WeatherIcon";

const HOUR_MS = 3_600_000;

export interface IntegratedForecastChartProps {
  date: LocalDate;
  timeZone: string;
  range: TimeRange;
  /** Current time when the selected day is today; draws the now line. */
  now: number | null;
  tides: DatasetState<TideData>;
  astronomy: DatasetState<AstronomyData>;
  weather: DatasetState<WeatherData>;
  windowHours: number;
  heightUnit: HeightUnit;
  windUnit: WindUnit;
  temperatureUnit: TemperatureUnit;
  timeFormat: TimeFormat;
  /** Changes when the theme changes so colors are re-read from CSS tokens. */
  appearance: string;
}

export default function IntegratedForecastChart(props: IntegratedForecastChartProps) {
  const { range, timeZone: tz, now } = props;
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);
  const [width, setWidth] = useState(0);
  const [colors, setColors] = useState<ChartColors | null>(null);
  const [hoverTime, setHoverTime] = useState<number | null>(null);

  const tides = usableData(props.tides);
  const astronomy = usableData(props.astronomy);
  const weather = usableData(props.weather);

  useEffect(() => setColors(readChartColors()), [props.appearance]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const chart = echarts.init(el, null, { renderer: "svg" });
    chartRef.current = chart;
    chart.on("updateAxisPointer", (event: unknown) => {
      const info = (event as { axesInfo?: { value: number }[] }).axesInfo;
      setHoverTime(info && info.length ? info[0].value : null);
    });
    chart.getZr().on("globalout", () => setHoverTime(null));
    const observer = new ResizeObserver(() => {
      setWidth(el.clientWidth);
      chart.resize();
    });
    observer.observe(el);
    setWidth(el.clientWidth);
    return () => {
      observer.disconnect();
      chart.dispose();
      chartRef.current = null;
    };
  }, []);

  const windows = useMemo(
    () => (tides ? tidalWindows(tides.events, props.windowHours) : []),
    [tides, props.windowHours],
  );

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !colors) return;
    if (width === 0) return;
    chart.setOption(buildOption({ ...props, tides, astronomy, weather, windows, colors, width }), { notMerge: true });
  }, [props, tides, astronomy, weather, windows, colors, width]);

  const hours = weather ? hourlyInRange(weather.hourly, range) : [];
  const hourWidth = width > 0 ? plotWidth(width) / ((range.end - range.start) / HOUR_MS) : 0;
  const step = hourStep(hourWidth);
  const gutter = gutterLeft(width);
  const shownHours = hours.filter((_, i) => i % step === 0);
  const day = astronomy ? astronomyFor(astronomy.days, props.date) : null;
  const x = (t: number) => timeToX(t, range.start, range.end, width);
  const hoveredHour =
    hoverTime === null
      ? null
      : shownHours.find((h) => {
          const t = Date.parse(h.time);
          return hoverTime >= t && hoverTime < t + step * HOUR_MS;
        });

  const tideMessage = props.tides.status !== "available" && props.tides.status !== "stale";
  const periodMessage = props.astronomy.status !== "available" && props.astronomy.status !== "stale";
  const weatherMessage = props.weather.status !== "available" && props.weather.status !== "stale";

  return (
    <div className="relative" style={{ height: CHART_HEIGHT }}>
      <div
        ref={containerRef}
        role="img"
        aria-label={describe(props, tides, astronomy)}
        className="absolute inset-0"
        style={{ touchAction: "pan-y" }}
      />

      {/* Hourly rows and lane labels share the chart's time-to-pixel mapping */}
      <div aria-hidden className="pointer-events-none absolute inset-0 text-[11px] leading-none">
        {hoveredHour && width > 0 && (
          <div
            className="absolute bg-surface-sunken"
            style={{
              left: x(Date.parse(hoveredHour.time)),
              width: hourWidth * step,
              top: LANES.wind.top,
              height: LANES.weather.top + LANES.weather.height - LANES.wind.top,
            }}
          />
        )}

        <LaneLabel gutter={gutter} top={LANES.periods.top + LANES.periods.height / 2} text="Periods" />
        <LaneLabel gutter={gutter} top={LANES.wind.top + 9} text="Wind" />
        <LaneLabel
          gutter={gutter}
          top={LANES.wind.top + 27}
          text={props.windUnit === "kmh" ? "km/h" : props.windUnit === "ms" ? "m/s" : props.windUnit}
          muted
        />
        <LaneLabel gutter={gutter} top={LANES.wind.top + 45} text="Gusts" muted />
        <LaneLabel gutter={gutter} top={LANES.weather.top + 9} text="Weather" />
        <LaneLabel gutter={gutter} top={LANES.weather.top + 27} text={`°${props.temperatureUnit}`} muted />
        <LaneLabel gutter={gutter} top={LANES.weather.top + 45} text="Precip" muted />

        {width > 0 &&
          shownHours.map((h) => {
            const t = Date.parse(h.time);
            const center = x(t + (step * HOUR_MS) / 2);
            const cell = (top: number, child: ReactNode, className?: string) => (
              <div
                className={cn(
                  "absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center gap-0.5 tabular-nums",
                  className,
                )}
                style={{ left: center, top }}
              >
                {child}
              </div>
            );
            const significantRain = h.precipProbability >= 0.3;
            return (
              <div key={h.time}>
                {cell(
                  LANES.wind.top + 9,
                  <>
                    <ArrowUp
                      className="size-3 text-wind"
                      strokeWidth={2.25}
                      style={{ transform: `rotate(${h.windFromDeg + 180}deg)` }}
                    />
                    <span className="text-[10px] text-ink-secondary">{compassPoint(h.windFromDeg)}</span>
                  </>,
                )}
                {cell(LANES.wind.top + 27, formatWindValue(h.windSpeedMs, props.windUnit), "font-medium text-ink")}
                {cell(
                  LANES.wind.top + 45,
                  h.windGustMs === null ? "—" : formatWindValue(h.windGustMs, props.windUnit),
                  "text-ink-muted",
                )}
                {cell(
                  LANES.weather.top + 9,
                  <WeatherIcon
                    condition={h.condition}
                    daylight={isDaylight(day, t + HOUR_MS / 2)}
                    className="size-4 text-ink-secondary"
                  />,
                )}
                {cell(
                  LANES.weather.top + 27,
                  `${formatTemperatureValue(h.temperatureC, props.temperatureUnit)}°`,
                  "text-ink",
                )}
                {cell(
                  LANES.weather.top + 45,
                  formatPercent(h.precipProbability),
                  significantRain ? "font-medium text-wind" : "text-ink-muted",
                )}
              </div>
            );
          })}
      </div>

      {tideMessage && (
        <LaneMessage gutter={gutter} lane={LANES.tide}>
          <SectionMessage state={props.tides} loadingText="Loading tide predictions…" />
        </LaneMessage>
      )}
      {periodMessage && (
        <LaneMessage gutter={gutter} lane={LANES.periods}>
          <SectionMessage state={props.astronomy} loadingText="Loading fishing periods…" />
        </LaneMessage>
      )}
      {weatherMessage && (
        <LaneMessage
          gutter={gutter}
          lane={{
            top: LANES.wind.top,
            height: LANES.weather.top + LANES.weather.height - LANES.wind.top,
          }}
        >
          <SectionMessage state={props.weather} loadingText="Loading wind and weather…" />
        </LaneMessage>
      )}
    </div>
  );
}

function LaneLabel({
  gutter,
  top,
  text,
  muted = false,
}: {
  gutter: number;
  top: number;
  text: string;
  muted?: boolean;
}) {
  return (
    <div
      className={cn("absolute left-0 -translate-y-1/2", muted ? "text-ink-muted" : "font-medium text-ink-secondary")}
      style={{ top, width: gutter - 8 }}
    >
      {text}
    </div>
  );
}

function LaneMessage({
  gutter,
  lane,
  children,
}: {
  gutter: number;
  lane: { top: number; height: number };
  children: ReactNode;
}) {
  return (
    <div
      className="absolute flex items-center justify-center bg-surface/80"
      style={{
        left: gutter,
        right: GUTTER_RIGHT,
        top: lane.top,
        height: lane.height,
      }}
    >
      {children}
    </div>
  );
}

function describe(
  props: IntegratedForecastChartProps,
  tides: TideData | null,
  astronomy: AstronomyData | null,
): string {
  const parts = [`Forecast timeline for ${props.date}.`];
  if (tides) {
    const events = eventsInRange(tides.events, props.range);
    parts.push(
      events
        .map(
          (e) =>
            `${e.type === "high" ? "High" : "Low"} tide ${formatTime(e.time, props.timeZone, props.timeFormat)}, ${formatHeightValue(e.heightM, props.heightUnit)} ${props.heightUnit}`,
        )
        .join("; ") + ".",
    );
  }
  if (astronomy) {
    const periods = periodsInRange(astronomy.solunar, props.range);
    parts.push(
      periods
        .map(
          (p) =>
            `${p.type === "major" ? "Major" : "Minor"} period ${formatTime(p.start, props.timeZone, props.timeFormat)} to ${formatTime(p.end, props.timeZone, props.timeFormat)}`,
        )
        .join("; ") + ".",
    );
  }
  return parts.join(" ");
}

interface OptionInput extends Omit<IntegratedForecastChartProps, "tides" | "astronomy" | "weather"> {
  tides: TideData | null;
  astronomy: AstronomyData | null;
  weather: WeatherData | null;
  windows: ReturnType<typeof tidalWindows>;
  colors: ChartColors;
  width: number;
}

type AnyOption = Record<string, unknown>;

function buildOption(i: OptionInput): echarts.EChartsCoreOption {
  const { range, colors: c, timeZone: tz } = i;
  const toUnit = (m: number) => convertHeight(m, i.heightUnit);
  const lanes = [LANES.tide, LANES.periods, LANES.wind, LANES.weather];

  // Narrow plots label every six hours so tick labels never touch
  const tickHours = plotWidth(i.width) / 8 < 44 ? 6 : 3;
  const grid = lanes.map((l) => ({
    left: gutterLeft(i.width),
    right: GUTTER_RIGHT,
    top: l.top,
    height: l.height,
  }));
  const xAxis = lanes.map((_, index) => ({
    type: "value",
    gridIndex: index,
    min: range.start,
    max: range.end,
    interval: tickHours * HOUR_MS,
    axisLine: { show: index === 0, lineStyle: { color: c.rule } },
    axisTick: { show: false },
    splitLine: { show: true, lineStyle: { color: c.rule, width: 1 } },
    axisLabel: {
      show: index === 0,
      color: c.inkMuted,
      fontSize: 11,
      margin: 8,
      showMaxLabel: false,
      formatter: (v: number) => formatHourTick(v, tz, i.timeFormat),
    },
    axisPointer: { show: true, label: { show: false } },
  }));

  const series: AnyOption[] = [];
  const windowAreas = i.windows
    .filter((w) => w.end > range.start && w.start < range.end)
    .map((w) => [
      {
        xAxis: Math.max(w.start, range.start),
        itemStyle: {
          color: withAlpha(c.tide, w.type === "high" ? 0.16 : 0.07),
        },
      },
      { xAxis: Math.min(w.end, range.end) },
    ]);

  let yMin = 0;
  let yMax = 1;
  if (i.tides) {
    const points = tideSeries(i.tides.curve, range);
    const heights = points.map(([, h]) => toUnit(h));
    const lo = Math.min(...heights);
    const hi = Math.max(...heights);
    const span = Math.max(hi - lo, 0.5);
    yMin = Math.floor(lo - span * 0.32);
    yMax = Math.ceil(hi + span * 0.3);

    const nowLine =
      i.now !== null && i.now >= range.start && i.now < range.end
        ? {
            silent: true,
            symbol: "none",
            lineStyle: { color: c.ink, width: 1, type: "solid" },
            label: {
              formatter: "Now",
              position: "end",
              color: c.ink,
              fontSize: 11,
              fontWeight: 500,
            },
            data: [{ xAxis: i.now }],
          }
        : undefined;

    series.push({
      id: "tide",
      type: "line",
      xAxisIndex: 0,
      yAxisIndex: 0,
      data: points.map(([t, h]) => [t, toUnit(h)]),
      showSymbol: false,
      smooth: false,
      lineStyle: { color: c.tide, width: 2 },
      areaStyle: { color: c.tideFill, origin: "start" },
      emphasis: { disabled: true },
      z: 3,
      markArea: { silent: true, data: windowAreas },
      markLine: nowLine,
    });

    const events = eventsInRange(i.tides.events, range);
    series.push({
      id: "tide-events",
      type: "scatter",
      xAxisIndex: 0,
      yAxisIndex: 0,
      symbolSize: 7,
      itemStyle: { color: c.surface, borderColor: c.tide, borderWidth: 2 },
      emphasis: { disabled: true },
      z: 5,
      data: events.map((e) => {
        const t = Date.parse(e.time);
        const f = (t - range.start) / (range.end - range.start);
        return {
          value: [t, toUnit(e.heightM)],
          label: {
            show: true,
            position: e.type === "high" ? "top" : "bottom",
            distance: 6,
            align: f < 0.04 ? "left" : f > 0.96 ? "right" : "center",
            formatter: `{t|${formatTime(e.time, tz, i.timeFormat)}}\n{h|${formatHeightValue(e.heightM, i.heightUnit)} ${i.heightUnit}}`,
            rich: {
              t: {
                fontSize: 11,
                fontWeight: 600,
                color: c.ink,
                lineHeight: 14,
                fontFamily: "inherit",
              },
              h: { fontSize: 11, color: c.inkSecondary, lineHeight: 14 },
            },
          },
        };
      }),
    });

    // Label each rising and falling segment at its midpoint
    const all = i.tides.events;
    const trendLabels = all.slice(1).flatMap((e, k) => {
      const prev = all[k];
      const mid = (Date.parse(prev.time) + Date.parse(e.time)) / 2;
      const h = tideHeightAt(i.tides!.curve, mid);
      // Labels sit to the right of the point, so skip any too close to the right edge to fit
      const f = (mid - range.start) / (range.end - range.start);
      if (f < 0 || f > 0.94 || h === null) return [];
      return [
        {
          value: [mid, toUnit(h)],
          label: { formatter: e.type === "high" ? "Rising" : "Falling" },
        },
      ];
    });
    series.push({
      id: "tide-trend",
      type: "scatter",
      xAxisIndex: 0,
      yAxisIndex: 0,
      symbolSize: 0,
      silent: true,
      data: trendLabels,
      label: {
        show: true,
        position: "right",
        distance: 8,
        color: c.inkMuted,
        fontSize: 10,
      },
    });
  }

  // Tidal windows continue through the periods lane so overlap is visible at a glance
  series.push({
    id: "periods-windows",
    type: "line",
    xAxisIndex: 1,
    yAxisIndex: 1,
    data: [
      [range.start, 0],
      [range.end, 0],
    ],
    symbol: "none",
    showSymbol: false,
    lineStyle: { opacity: 0 },
    silent: true,
    markArea: { silent: true, data: windowAreas },
  });

  if (i.astronomy) {
    const periods = periodsInRange(i.astronomy.solunar, range);
    series.push({
      id: "periods",
      type: "custom",
      xAxisIndex: 1,
      yAxisIndex: 1,
      silent: true,
      data: periods.map((p) => [Date.parse(p.start), Date.parse(p.end), p.type === "major" ? 1 : 0]),
      renderItem: (
        params: { coordSys: { x: number; width: number } },
        api: { value: (i: number) => number; coord: (v: number[]) => number[] },
      ) => {
        const major = api.value(2) === 1;
        const x0 = Math.max(api.coord([api.value(0), 0])[0], params.coordSys.x);
        const x1 = Math.min(api.coord([api.value(1), 0])[0], params.coordSys.x + params.coordSys.width);
        const h = major ? LANES.periods.height : LANES.periods.height * 0.6;
        const y = LANES.periods.top + (LANES.periods.height - h) / 2;
        const fill = major ? c.solunarMajor : c.solunarMinor;
        const text = major ? "Major" : "Minor";
        const children: AnyOption[] = [
          {
            type: "rect",
            shape: { x: x0, y, width: Math.max(0, x1 - x0), height: h, r: 2 },
            style: { fill },
          },
        ];
        if (x1 - x0 > (major ? 44 : 38)) {
          children.push({
            type: "text",
            style: {
              text,
              x: x0 + 6,
              y: y + h / 2,
              verticalAlign: "middle",
              fill: readableOn(fill, c.ink, c.surface),
              fontSize: 11,
              fontWeight: 500,
            },
          });
        }
        return { type: "group", children };
      },
    });
  }

  // Invisible series on the wind and weather lanes so the shared crosshair spans them
  for (const index of [2, 3]) {
    series.push({
      type: "line",
      xAxisIndex: index,
      yAxisIndex: index,
      data: [
        [range.start, 0],
        [range.end, 0],
      ],
      symbol: "none",
      showSymbol: false,
      lineStyle: { opacity: 0 },
      silent: true,
    });
  }

  return {
    animation: false,
    textStyle: {
      fontFamily: "var(--font-plex-sans), ui-sans-serif, system-ui, sans-serif",
    },
    grid,
    xAxis,
    yAxis: lanes.map((_, index) =>
      index === 0
        ? {
            type: "value",
            gridIndex: 0,
            min: yMin,
            max: yMax,
            splitNumber: 4,
            name: i.tides ? i.heightUnit : "",
            nameGap: 12,
            nameTextStyle: { color: c.inkMuted, fontSize: 11, align: "right" },
            axisLabel: {
              show: i.tides !== null,
              color: c.inkMuted,
              fontSize: 11,
              formatter: (v: number) => String(Math.round(v * 10) / 10).replace("-", "\u2212"),
            },
            splitLine: { lineStyle: { color: c.rule } },
          }
        : { type: "value", gridIndex: index, min: 0, max: 1, show: false },
    ),
    axisPointer: { link: [{ xAxisIndex: "all" }] },
    tooltip: {
      trigger: "axis",
      axisPointer: { type: "line", lineStyle: { color: c.inkMuted, width: 1 } },
      backgroundColor: c.surface,
      borderColor: c.ruleStrong,
      borderWidth: 1,
      padding: [8, 10],
      textStyle: { color: c.ink, fontSize: 12 },
      confine: true,
      extraCssText: "box-shadow:none;border-radius:4px;",
      position: (
        point: number[],
        _params: unknown,
        _dom: unknown,
        _rect: unknown,
        size: { contentSize: number[]; viewSize: number[] },
      ) => {
        const [x] = point;
        const w = size.contentSize[0];
        const left = x + 16 + w > size.viewSize[0] ? x - 16 - w : x + 16;
        return [left, LANES.periods.top - 6];
      },
      formatter: (params: { axisValue: number }[] | { axisValue: number }) => {
        const at = Array.isArray(params) ? params[0]?.axisValue : params.axisValue;
        if (typeof at !== "number") return "";
        return forecastTooltip({
          at,
          timeZone: tz,
          timeFormat: i.timeFormat,
          heightUnit: i.heightUnit,
          windUnit: i.windUnit,
          temperatureUnit: i.temperatureUnit,
          windowHours: i.windowHours,
          tides: i.tides,
          windows: i.windows,
          astronomy: i.astronomy,
          weather: i.weather,
          colors: c,
        });
      },
    },
    series,
  };
}

"use client";

import { ArrowUp, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

import { FISH_PATH, fishRow } from "@/components/activity/fish";
import { SectionMessage } from "@/components/status/SectionMessage";
import { buildActivityModel, type ActivityModel } from "@/lib/activity/engine";
import { levelText, unavailableText } from "@/lib/activity/describe";
import { compassPoint } from "@/lib/format/direction";
import { formatHourTick, formatTime } from "@/lib/format/time";
import {
  convertHeight,
  DASH,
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
  lightRegions,
  periodsInRange,
  tideSeries,
  tidalWindows,
  type TimeRange,
} from "@/lib/forecast/day";
import { usableData, type DatasetState } from "@/lib/hooks/dataset-state";
import type { AstronomyData, HourBasis, LocalDate, TideData, WeatherData } from "@/lib/types";
import { cn } from "@/lib/utils";

import { echarts } from "./echarts";
import {
  GUTTER_RIGHT,
  READOUT_HEIGHT,
  chartHeightFor,
  gutterLeft,
  hourStep,
  lanesBottom,
  lanesFor,
  plotWidth,
  timeToX,
} from "./chart-layout";
import { tideAxis } from "./tide-axis";
import { daylightFills, readChartColors, readableOn, withAlpha, type ChartColors } from "./chart-theme";
import { conditionsAt, forecastTooltip, type TooltipInput } from "./forecast-tooltip";
import { WeatherIcon } from "./WeatherIcon";

const HOUR_MS = 3_600_000;

/** The narrowest a fishing-window segment is drawn, so an interval of a few minutes still shows. */
const MIN_SEGMENT_PX = 2;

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
  showWindows: boolean;
  showNight: boolean;
  /** Fires when the visitor pins an hour. Hovering the curve does not call this. */
  onPin?: () => void;
}

/** Pins snap to the hour, the resolution of the wind and weather forecast. */
function snapToHour(t: number, range: TimeRange): number {
  const snapped = range.start + Math.round((t - range.start) / HOUR_MS) * HOUR_MS;
  return Math.min(Math.max(snapped, range.start), range.end - HOUR_MS);
}

export default function IntegratedForecastChart(props: IntegratedForecastChartProps) {
  const { range, timeZone: tz, now } = props;
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);
  const [width, setWidth] = useState(0);
  const [colors, setColors] = useState<ChartColors | null>(null);
  const [hoverTime, setHoverTime] = useState<number | null>(null);
  const [pinned, setPinned] = useState<number | null>(null);
  // The click handler is bound once, so it reads the current range and width from here
  const geometry = useRef({ range, width: 0 });
  geometry.current = { range, width };
  const onPinRef = useRef(props.onPin);
  onPinRef.current = props.onPin;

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
    chart.getZr().on("click", (event: { offsetX: number; offsetY: number }) => {
      const { range: r, width: w } = geometry.current;
      const left = gutterLeft(w);
      if (event.offsetX < left || event.offsetX > left + plotWidth(w) || event.offsetY > lanesBottom(lanesFor(w))) return;
      const t = snapToHour(r.start + ((event.offsetX - left) / plotWidth(w)) * (r.end - r.start), r);
      let pinned = false;
      setPinned((current) => {
        const next = current === t ? null : t;
        pinned = next !== null;
        return next;
      });
      if (pinned) onPinRef.current?.();
    });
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

  // A pin belongs to the day it was made on
  useEffect(() => setPinned(null), [props.date]);

  const windows = useMemo(
    () => (tides ? tidalWindows(tides.events, props.windowHours) : []),
    [tides, props.windowHours],
  );
  // Independent of the tidal-window setting: only tide events, astronomy and the time zone
  const activity = useMemo(
    () => (tides && astronomy ? buildActivityModel({ tides, astronomy, timeZone: tz }) : null),
    [tides, astronomy, tz],
  );

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !colors) return;
    if (width === 0) return;
    chart.setOption(buildOption({ ...props, tides, astronomy, weather, windows, activity, colors, width, pinned }), {
      notMerge: true,
    });
  }, [props, tides, astronomy, weather, windows, activity, colors, width, pinned]);

  /** Start of the clock hour containing `t`, the unit the activity lane is drawn in. */
  const slotStart = (t: number) => range.start + Math.floor((t - range.start) / HOUR_MS) * HOUR_MS;
  const hours = weather ? hourlyInRange(weather.hourly, range) : [];
  const hourWidth = width > 0 ? plotWidth(width) / ((range.end - range.start) / HOUR_MS) : 0;
  const step = hourStep(hourWidth);
  const gutter = gutterLeft(width);
  const LANES = lanesFor(width);
  const LANES_BOTTOM = lanesBottom(LANES);
  const CHART_HEIGHT = chartHeightFor(width);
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

  // Runs of consecutive hours with the same basis, for the solid and dashed rules
  const hasObserved = hours.some((h) => h.basis === "observed");
  const basisRuns = hours.reduce<{ basis: HourBasis; start: number; end: number }[]>((runs, h) => {
    const start = Date.parse(h.time);
    const last = runs[runs.length - 1];
    if (last && last.basis === h.basis && last.end === start) last.end = start + HOUR_MS;
    else runs.push({ basis: h.basis, start, end: start + HOUR_MS });
    return runs;
  }, []);
  const elapsedEnd = now === null ? range.start : Math.min(now, range.end);

  const pinnedHour =
    pinned === null
      ? null
      : shownHours.find((h) => {
          const t = Date.parse(h.time);
          return pinned >= t && pinned < t + step * HOUR_MS;
        });

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const move = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (move !== 0) {
      event.preventDefault();
      const from = pinned ?? (now !== null && now >= range.start && now < range.end ? now : range.start);
      setPinned(snapToHour(pinned === null ? from : from + move * HOUR_MS, range));
    } else if (event.key === "Escape" && pinned !== null) {
      event.preventDefault();
      setPinned(null);
    }
  };

  const readoutInput: TooltipInput | null =
    pinned !== null && colors
      ? {
          at: pinned,
          timeZone: tz,
          timeFormat: props.timeFormat,
          heightUnit: props.heightUnit,
          windUnit: props.windUnit,
          temperatureUnit: props.temperatureUnit,
          windowHours: props.windowHours,
          tides,
          windows,
          astronomy,
          weather,
          range,
          activity,
          colors,
        }
      : null;
  const nowInRange = now !== null && now >= range.start && now < range.end;

  const activityBlocker = tides ? (astronomy ? null : props.astronomy) : props.tides;

  // The National Weather Service forecast starts at the hour it was last issued, so hours earlier in the
  // day have no wind or weather. Say so in the empty stretch instead of leaving it blank.
  const firstHour = hours.length > 0 ? Date.parse(hours[0].time) : null;
  const gapWidth = firstHour !== null && width > 0 ? x(Math.min(firstHour, range.end)) - gutter : 0;
  const tideMessage = props.tides.status !== "available" && props.tides.status !== "stale";
  const periodMessage = props.astronomy.status !== "available" && props.astronomy.status !== "stale";
  const weatherMessage = props.weather.status !== "available" && props.weather.status !== "stale";
  const weatherGap = !weatherMessage && gapWidth >= 96;

  return (
    <div>
      <div
        role="group"
        tabIndex={0}
        aria-label={`${describe(props, tides, astronomy, activity)} Use the left and right arrow keys to inspect an hour.`}
        onKeyDown={onKeyDown}
        // Until the chart is measured, CSS picks the height a phone or wide screen will end up with
        className={cn("relative cursor-crosshair rounded-sm", width === 0 && "h-[452px] sm:h-[515px]")}
        style={width > 0 ? { height: CHART_HEIGHT } : undefined}
      >
        <div ref={containerRef} aria-hidden className="absolute inset-0" style={{ touchAction: "pan-y" }} />

        {/* Hourly rows and lane labels share the chart's time-to-pixel mapping */}
        <div aria-hidden className="pointer-events-none absolute inset-0 text-xs leading-none">
          {/* Hours already past are shaded, and a solid rule marks measured hours where a dashed one marks forecast */}
          {width > 0 && hasObserved && (
            <>
              {elapsedEnd > range.start && (
                <div
                  className="absolute bg-surface-sunken/60"
                  style={{
                    left: gutter,
                    width: x(elapsedEnd) - gutter,
                    top: LANES.wind.top,
                    height: LANES_BOTTOM - LANES.wind.top,
                  }}
                />
              )}
              {basisRuns.flatMap((run) =>
                [LANES.wind.top, LANES.weather.top].map((top) => (
                  <div
                    key={`${run.basis}-${run.start}-${top}`}
                    className={cn(
                      "absolute border-t-2",
                      run.basis === "observed" ? "border-solid border-ink-secondary" : "border-dashed border-ink-muted",
                    )}
                    style={{ left: x(run.start) + 1, width: x(run.end) - x(run.start) - 2, top: top - 1 }}
                  />
                )),
              )}
            </>
          )}
          {pinnedHour && width > 0 && (
            <div
              className="absolute bg-accent-soft"
              style={{
                left: x(Date.parse(pinnedHour.time)),
                width: hourWidth * step,
                top: LANES.wind.top,
                height: LANES_BOTTOM - LANES.wind.top,
              }}
            />
          )}
          {hoveredHour && hoveredHour !== pinnedHour && width > 0 && (
            <div
              className="absolute bg-surface-sunken"
              style={{
                left: x(Date.parse(hoveredHour.time)),
                width: hourWidth * step,
                top: LANES.wind.top,
                height: LANES_BOTTOM - LANES.wind.top,
              }}
            />
          )}
          {/* The activity cells are drawn by the chart, so the selected hour is outlined rather than filled */}
          {width > 0 &&
            [pinned, hoverTime !== null && pinned !== null && slotStart(hoverTime) === pinned ? null : hoverTime].map(
              (t, k) =>
                t !== null && (
                  <div
                    key={k}
                    className={cn("absolute rounded-[2px] border", k === 0 ? "border-2 border-accent" : "border-ink-muted")}
                    style={{
                      left: x(slotStart(t)),
                      width: hourWidth,
                      top: LANES.activity.top - 1,
                      height: LANES.activity.height + 2,
                    }}
                  />
                ),
            )}
          {/* The tide lane draws its own now line; this carries it through the lanes below */}
          {nowInRange && width > 0 && (
            <div
              className="absolute w-px bg-ink/50"
              style={{ left: x(now), top: LANES.periods.top, height: LANES_BOTTOM - LANES.periods.top }}
            />
          )}
          {pinned !== null && width > 0 && (
            <>
              <div
                className="absolute w-[1.5px] -translate-x-1/2 bg-accent"
                style={{ left: x(pinned), top: LANES.tide.top, height: LANES_BOTTOM - LANES.tide.top }}
              />
              <div
                className="absolute -translate-x-1/2 rounded-[3px] bg-accent px-1.5 py-[3px] text-[11px] font-medium tabular-nums text-surface"
                style={{ left: Math.min(Math.max(x(pinned), gutter + 28), width - GUTTER_RIGHT - 28), top: 4 }}
              >
                {formatTime(pinned, tz, props.timeFormat)}
              </div>
            </>
          )}

          {/* Day, twilight and night as one thin strip, so they do not tint the lanes the tide and wind sit in */}
          {width > 0 && props.showNight && colors && day?.sunrise && day.sunset && (
            <div
              className="absolute overflow-hidden rounded-[2px]"
              style={{ left: gutter, width: plotWidth(width), top: LANES.daylight.top, height: LANES.daylight.height }}
            >
              <div className="absolute inset-0" style={{ background: daylightFills(colors).day }} />
              {lightRegions(day, range).map((r) => (
                <div
                  key={`${r.kind}-${r.start}`}
                  className="absolute inset-y-0"
                  style={{
                    left: x(r.start) - gutter,
                    width: x(r.end) - x(r.start),
                    // Opaque underlay so a region replaces the day fill instead of stacking on it
                    backgroundColor: colors.surface,
                    backgroundImage: `linear-gradient(${daylightFills(colors)[r.kind]}, ${daylightFills(colors)[r.kind]})`,
                  }}
                />
              ))}
            </div>
          )}
          {props.showNight && day?.sunrise && day.sunset && (
            <LaneLabel gutter={gutter} top={LANES.daylight.top + LANES.daylight.height / 2} text="Daylight" muted small />
          )}
          <LaneLabel gutter={gutter} top={LANES.periods.top + LANES.periods.height / 2} text="Periods" />
          <LaneLabel gutter={gutter} top={LANES.activity.top + LANES.activity.height / 2} text="Best times" small />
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
              const significantRain = h.precipProbability !== null && h.precipProbability >= 0.3;
              return (
                <div key={h.time}>
                  {cell(
                    LANES.wind.top + 9,
                    h.windFromDeg === null ? (
                      <span className="text-ink-muted">{DASH}</span>
                    ) : (
                      <>
                        <ArrowUp
                          className="size-3 text-wind"
                          strokeWidth={2.25}
                          style={{ transform: `rotate(${h.windFromDeg + 180}deg)` }}
                        />
                        <span className="text-[11px] text-ink-secondary">{compassPoint(h.windFromDeg)}</span>
                      </>
                    ),
                  )}
                  {cell(LANES.wind.top + 27, formatWindValue(h.windSpeedMs, props.windUnit), "font-medium text-ink")}
                  {cell(
                    LANES.wind.top + 45,
                    formatWindValue(h.windGustMs, props.windUnit),
                    "text-ink-muted",
                  )}
                  {cell(
                    LANES.weather.top + 9,
                    h.condition === null ? (
                      <span className="text-ink-muted">{DASH}</span>
                    ) : (
                      <WeatherIcon
                        condition={h.condition}
                        daylight={isDaylight(day, t + HOUR_MS / 2)}
                        className="size-4 text-ink-secondary"
                      />
                    ),
                  )}
                  {cell(
                    LANES.weather.top + 27,
                    h.temperatureC === null ? DASH : `${formatTemperatureValue(h.temperatureC, props.temperatureUnit)}°`,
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
        {activityBlocker && (
          <LaneMessage gutter={gutter} lane={LANES.activity}>
            <SectionMessage
              state={activityBlocker}
              loadingText="Loading fishing activity…"
              className="text-xs"
            />
          </LaneMessage>
        )}
        {weatherGap && (
          <div
            aria-hidden
            className="pointer-events-none absolute flex items-center justify-center px-3 text-center text-xs leading-snug text-ink-muted"
            style={{
              left: gutter,
              width: gapWidth,
              top: LANES.wind.top,
              height: LANES.wind.height,
            }}
          >
            Earlier hours have no station reports
          </div>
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
      <PinnedReadout input={readoutInput} onClear={() => setPinned(null)} />
    </div>
  );
}

/** Every condition at the pinned hour, or how to pin one. Fixed height so pinning never moves the page. */
function PinnedReadout({ input, onClear }: { input: TooltipInput | null; onClear: () => void }) {
  return (
    <div aria-live="polite" className="flex items-start gap-3 pt-2 text-[13px]" style={{ minHeight: READOUT_HEIGHT }}>
      {input ? (
        <>
          <span className="shrink-0 font-semibold tabular-nums text-ink">
            {formatTime(input.at, input.timeZone, input.timeFormat)}
          </span>
          <ul className="flex min-w-0 flex-1 flex-wrap gap-x-4 gap-y-1 text-ink-secondary">
            {conditionsAt(input).map((r) => (
              <li key={r.text} className="flex items-center gap-1.5 tabular-nums">
                {r.color && (
                  <span aria-hidden className="size-2 shrink-0 rounded-[1px]" style={{ background: r.color }} />
                )}
                {r.text}
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={onClear}
            className="inline-flex shrink-0 items-center gap-1 rounded-sm text-xs text-ink-muted hover:text-ink"
          >
            <X aria-hidden className="size-3.5" />
            Unpin
          </button>
        </>
      ) : (
        <span className="text-xs text-ink-muted">
          <span className="sm:hidden">Tap the chart to inspect an hour.</span>
          <span className="max-sm:hidden">Click the chart, or focus it and use the arrow keys, to pin an hour.</span>
        </span>
      )}
    </div>
  );
}

function LaneLabel({
  gutter,
  top,
  text,
  muted = false,
  small = false,
}: {
  gutter: number;
  top: number;
  text: string;
  muted?: boolean;
  /** A smaller face for labels that must fit a phone's narrow gutter, wrapping onto two lines if need be. */
  small?: boolean;
}) {
  return (
    <div
      className={cn(
        "absolute left-0 -translate-y-1/2",
        muted ? "text-ink-muted" : "font-medium text-ink-secondary",
        small && "text-[10.5px] leading-[1.15]",
      )}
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
  activity: ActivityModel | null,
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
  if (activity) {
    const day = activity.day(props.range);
    const fmt = (t: number) => formatTime(t, props.timeZone, props.timeFormat);
    parts.push(
      day.level === null
        ? `Fishing activity ${unavailableText(day.missing).toLowerCase()}.`
        : `Fishing activity for the day ${levelText(day.level)}.`,
    );
    if (day.windows.length > 0) {
      parts.push(
        `Best fishing times: ${day.windows.map((w) => `${fmt(w.start)} to ${fmt(w.end)} (${levelText(w.level)})`).join("; ")}.`,
      );
    }
  }
  return parts.join(" ");
}

interface OptionInput extends Omit<IntegratedForecastChartProps, "tides" | "astronomy" | "weather"> {
  tides: TideData | null;
  astronomy: AstronomyData | null;
  weather: WeatherData | null;
  windows: ReturnType<typeof tidalWindows>;
  activity: ActivityModel | null;
  colors: ChartColors;
  width: number;
  pinned: number | null;
}

type AnyOption = Record<string, unknown>;

/** Height on the drawn line at `t`, interpolating between its points, in meters. Null outside it. */
function heightOnLine(points: readonly [number, number][], t: number): number | null {
  for (let k = 1; k < points.length; k++) {
    const [t0, h0] = points[k - 1];
    const [t1, h1] = points[k];
    if (t >= t0 && t <= t1) return t1 === t0 ? h0 : h0 + ((h1 - h0) * (t - t0)) / (t1 - t0);
  }
  return null;
}

function buildOption(i: OptionInput): echarts.EChartsCoreOption {
  const { range, colors: c, timeZone: tz } = i;
  const LANES = lanesFor(i.width);
  const toUnit = (m: number) => convertHeight(m, i.heightUnit);
  // The activity lane is last in the index order but sits between periods and wind on screen
  const lanes = [LANES.tide, LANES.periods, LANES.wind, LANES.weather, LANES.activity];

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
    splitLine: { show: true, lineStyle: { color: c.rule, width: 1, opacity: 0.6 } },
    axisLabel: {
      show: index === 0,
      color: c.inkMuted,
      fontSize: 12,
      margin: 8,
      showMaxLabel: false,
      formatter: (v: number) => formatHourTick(v, tz, i.timeFormat),
    },
    axisPointer: { show: true, label: { show: false } },
  }));

  const series: AnyOption[] = [];
  const windowAreas = (i.showWindows ? i.windows : [])
    .filter((w) => w.end > range.start && w.start < range.end)
    .map((w) => [
      {
        xAxis: Math.max(w.start, range.start),
        itemStyle: {
          color: withAlpha(c.tide, w.type === "high" ? 0.09 : 0.04),
        },
      },
      { xAxis: Math.min(w.end, range.end) },
    ]);

  let yMin = 0;
  let yMax = 1;
  let yStep = 1;
  if (i.tides) {
    // The curve is sampled every few minutes, so the high and low markers are added as points of it. That
    // keeps every marker exactly on the line however the event times fall between samples.
    const eventPoints = eventsInRange(i.tides.events, range).map((e): [number, number] => [Date.parse(e.time), e.heightM]);
    const points = [
      ...tideSeries(i.tides.curve, range).filter(([t]) => !eventPoints.some(([et]) => et === t)),
      ...eventPoints,
    ].sort((a, b) => a[0] - b[0]);
    const heights = points.filter(([t]) => t >= range.start && t <= range.end).map(([, h]) => toUnit(h));
    const axis = tideAxis({
      low: Math.min(...heights),
      high: Math.max(...heights),
      plotHeight: LANES.tide.height,
      minSpan: i.heightUnit === "ft" ? 0.5 : 0.15,
    });
    yMin = axis.min;
    yMax = axis.max;
    yStep = axis.step;

    const nowLine =
      i.now !== null && i.now >= range.start && i.now < range.end
        ? {
            silent: true,
            symbol: "none",
            lineStyle: { color: c.ink, width: 1.5, type: "solid" },
            label: {
              formatter: "Now",
              position: "end",
              distance: 4,
              color: c.surface,
              backgroundColor: c.ink,
              padding: [3, 6],
              borderRadius: 3,
              fontSize: 11,
              fontWeight: 600,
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
      lineStyle: { color: c.tide, width: 3, cap: "round", join: "round" },
      areaStyle: { color: c.tideFill, origin: "start" },
      emphasis: { disabled: true },
      z: 3,
      markArea: { silent: true, data: windowAreas },
      markLine: nowLine,
    });

    // The datum the heights are measured from, drawn once where it falls inside the range
    if (yMin < 0 && yMax > 0) {
      series.push({
        id: "datum",
        type: "line",
        xAxisIndex: 0,
        yAxisIndex: 0,
        data: [],
        silent: true,
        z: 1,
        markLine: {
          silent: true,
          symbol: "none",
          animation: false,
          lineStyle: { color: c.ruleStrong, width: 1, type: "solid" },
          label: {
            show: true,
            formatter: i.tides.datum,
            position: "insideEndTop",
            color: c.inkMuted,
            fontSize: 10,
          },
          data: [{ yAxis: 0 }],
        },
      });
    }

    if (i.now !== null && i.now >= range.start && i.now < range.end) {
      const h = heightOnLine(points, i.now);
      if (h !== null) {
        series.push({
          id: "tide-now",
          type: "scatter",
          xAxisIndex: 0,
          yAxisIndex: 0,
          silent: true,
          symbolSize: 11,
          itemStyle: { color: c.tide, borderColor: c.surface, borderWidth: 2.5 },
          z: 6,
          data: [[i.now, toUnit(h)]],
        });
      }
    }

    const events = eventsInRange(i.tides.events, range);
    // A label is about 64 px wide. One nearer an end than half of that is nudged back inside rather than clipped;
    // ECharts ignores `align` for labels above and below a point.
    const LABEL_HALF = 32;
    const plotW = plotWidth(i.width);
    series.push({
      id: "tide-events",
      type: "scatter",
      xAxisIndex: 0,
      yAxisIndex: 0,
      symbolSize: 9,
      itemStyle: { color: c.surface, borderColor: c.tide, borderWidth: 2.5 },
      emphasis: { disabled: true },
      z: 5,
      data: events.map((e) => {
        const t = Date.parse(e.time);
        const f = (t - range.start) / (range.end - range.start);
        const toLeft = f * plotW;
        const toRight = (1 - f) * plotW + GUTTER_RIGHT;
        const shift = toLeft < LABEL_HALF ? LABEL_HALF - toLeft : toRight < LABEL_HALF ? toRight - LABEL_HALF : 0;
        return {
          value: [t, toUnit(e.heightM)],
          label: {
            show: true,
            position: e.type === "high" ? "top" : "bottom",
            distance: 9,
            offset: [shift, 0],
            formatter: `{t|${formatTime(e.time, tz, i.timeFormat)}}\n{h|${formatHeightValue(e.heightM, i.heightUnit)} ${i.heightUnit}}`,
            // A surface-colored halo keeps labels legible over gridlines and shading
            rich: {
              t: {
                fontSize: 12,
                fontWeight: 600,
                color: c.ink,
                lineHeight: 16,
                fontFamily: "inherit",
                textBorderColor: c.surface,
                textBorderWidth: 3,
              },
              h: {
                fontSize: 11,
                color: c.inkMuted,
                lineHeight: 15,
                textBorderColor: c.surface,
                textBorderWidth: 3,
              },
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
      const h = heightOnLine(points, mid);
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
        opacity: 0.7,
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

  // Best times: the day's strongest couple of windows, drawn as continuous segments between the instants the
  // rating actually changes, with fish for the strength (three for High, four for Peak). Everything else is
  // blank, including real High ratings the readout still gives. A stretch that cannot be rated is outlined and
  // dashed, so a blank lane is never mistaken for missing data.
  if (i.activity) {
    const windows = i.activity.highlights(range);
    const unavailable = i.activity.spans(range).filter((s) => s.level === null);
    series.push({
      // One series per day, redrawn rather than morphed: a changed number of fish per segment otherwise leaves
      // elements from the previous day's layout behind
      id: `activity-${range.start}`,
      type: "custom",
      animation: false,
      xAxisIndex: 4,
      yAxisIndex: 4,
      silent: true,
      z: 2,
      // [start, end, level (0 = cannot be rated), index of the window for its Peak stretches]
      data: [
        ...windows.map((w, index) => [w.start, w.end, w.level, index]),
        ...unavailable.map((s) => [s.start, s.end, 0, -1]),
      ],
      renderItem: (
        params: { coordSys: { x: number; width: number } },
        api: { value: (i: number) => number; coord: (v: number[]) => number[] },
      ) => {
        const level = api.value(2);
        const x0 = Math.max(api.coord([api.value(0), 0])[0], params.coordSys.x);
        const x1 = Math.min(api.coord([api.value(1), 0])[0], params.coordSys.x + params.coordSys.width);
        const { top, height } = LANES.activity;
        // True width, with a floor so a very short interval is still a visible mark
        const w = Math.max(MIN_SEGMENT_PX, x1 - x0);
        if (level === 0) {
          const children: AnyOption[] = [
            {
              type: "rect",
              shape: { x: x0 + 0.5, y: top + 0.5, width: Math.max(0, w - 1), height: height - 1, r: 2 },
              style: { fill: "none", stroke: c.ruleStrong, lineWidth: 1, lineDash: [3, 3] },
            },
          ];
          if (w > 84) {
            children.push({
              type: "text",
              style: {
                text: "Unavailable",
                x: x0 + w / 2,
                y: top + height / 2,
                align: "center",
                verticalAlign: "middle",
                fill: c.inkMuted,
                fontSize: 11,
              },
            });
          }
          return { type: "group", children };
        }
        // Every element has an id of its own: reused by position, a path keeps the layout it was first drawn with
        const key = `${api.value(0)}-${api.value(1)}-${w.toFixed(1)}`;
        const clip = (t: number) =>
          Math.min(Math.max(api.coord([t, 0])[0], params.coordSys.x), params.coordSys.x + params.coordSys.width);
        // The window in a light fill, its Peak stretches in a stronger one, one row of fish for its strength
        const children: AnyOption[] = [
          {
            type: "rect",
            id: `${key}-window`,
            shape: { x: x0, y: top, width: w, height, r: 2 },
            style: { fill: withAlpha(c.accent, 0.16) },
          },
        ];
        for (const peak of windows[api.value(3)]?.peaks ?? []) {
          const p0 = clip(peak.start);
          children.push({
            type: "rect",
            id: `${key}-peak-${peak.start}`,
            shape: { x: p0, y: top, width: Math.max(MIN_SEGMENT_PX, clip(peak.end) - p0), height, r: 2 },
            style: { fill: withAlpha(c.accent, 0.34) },
          });
        }
        for (const [n, box] of fishRow(level, w, height).entries()) {
          children.push({
            type: "path",
            id: `${key}-fish-${n}`,
            shape: { pathData: FISH_PATH, x: x0 + box.x, y: top + box.y, width: box.w, height: box.h },
            style: { fill: c.accent },
          });
        }
        return { type: "group", children };
      },
    });
  } else {
    series.push({
      type: "line",
      xAxisIndex: 4,
      yAxisIndex: 4,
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
            interval: yStep,
            name: i.tides ? i.heightUnit : "",
            nameGap: 12,
            nameTextStyle: { color: c.inkMuted, fontSize: 11, align: "right" },
            axisLabel: {
              show: i.tides !== null,
              color: c.inkMuted,
              fontSize: 11,
              formatter: (v: number) => String(Math.round(v * 10) / 10).replace("-", "\u2212"),
            },
            splitLine: { lineStyle: { color: c.rule, opacity: 0.6 } },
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
          range: i.range,
          activity: i.activity,
          colors: c,
          hint: i.pinned === null ? "Click to pin this hour" : undefined,
        });
      },
    },
    series,
  };
}

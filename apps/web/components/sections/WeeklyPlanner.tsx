"use client";

import { ArrowUp } from "lucide-react";
import type { ReactNode } from "react";

import { WeatherIcon } from "@/components/forecast/WeatherIcon";
import { DataSourceLine } from "@/components/status/DataSourceLine";
import { SectionMessage } from "@/components/status/SectionMessage";
import { tidalWindows, type TidalWindow } from "@/lib/forecast/day";
import { useReportDate } from "@/lib/forecast/report-date";
import { plannerDays, type PlannerDay, type PlannerPeriod } from "@/lib/forecast/tables";
import { compassPoint } from "@/lib/format/direction";
import { WEATHER_LABELS } from "@/lib/format/labels";
import { formatLocalDateLabel, formatTime, formatTimeRange, type TimeFormat } from "@/lib/format/time";
import { WIND_UNIT_LABELS, formatPercent, formatTemperatureValue, formatWindValue } from "@/lib/format/units";
import { usableData } from "@/lib/hooks/dataset-state";
import { useAstronomy, useTides, useWeather } from "@/lib/hooks/forecast";
import { usePreferences } from "@/lib/prefs/PreferencesProvider";
import { cn } from "@/lib/utils";

import { ReportSection } from "./ReportSection";

const LABEL =
  "sticky left-0 z-10 w-[112px] min-w-[112px] bg-surface py-1.5 pr-3 text-left align-top text-xs font-medium text-ink-secondary";

function OverlapMark() {
  return (
    <>
      <span
        aria-hidden
        className="ml-1 inline-block size-1.5 -translate-y-px rounded-full border border-tide bg-tide"
      />
      <span className="sr-only"> (overlaps a tidal window)</span>
    </>
  );
}

function MiniTide({
  day,
  windows,
  yMin,
  yMax,
}: {
  day: PlannerDay;
  windows: readonly TidalWindow[];
  yMin: number;
  yMax: number;
}) {
  const { start, end } = day.range;
  const x = (t: number) => ((t - start) / (end - start)) * 100;
  const y = (h: number) => 30 - ((h - yMin) / (yMax - yMin || 1)) * 26 - 2;
  const path = day.curve.map(([t, h], i) => `${i ? "L" : "M"}${x(t).toFixed(2)},${y(h).toFixed(2)}`).join("");
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" className="h-8 w-full" aria-hidden>
      {windows
        .filter((w) => w.end > start && w.start < end)
        .map((w) => (
          <rect
            key={w.eventTime}
            x={x(Math.max(w.start, start))}
            width={x(Math.min(w.end, end)) - x(Math.max(w.start, start))}
            y={0}
            height={30}
            fill="var(--tide)"
            opacity={w.type === "high" ? 0.14 : 0.06}
          />
        ))}
      <path d={path} fill="none" stroke="var(--tide)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function Periods({
  items,
  timeZone,
  timeFormat,
}: {
  items: PlannerPeriod[];
  timeZone: string;
  timeFormat: TimeFormat;
}) {
  if (items.length === 0) return <span className="text-ink-muted">—</span>;
  return (
    <>
      {items.map(({ period, overlapsWindow }) => (
        <span key={period.start} className="block whitespace-nowrap">
          {formatTimeRange(period.start, period.end, timeZone, timeFormat)}
          {overlapsWindow && <OverlapMark />}
        </span>
      ))}
    </>
  );
}

export function WeeklyPlanner() {
  const { week, date, setDate, timeZone } = useReportDate();
  const { preferences } = usePreferences();
  const tidesState = useTides();
  const astronomyState = useAstronomy();
  const weatherState = useWeather();
  const tides = usableData(tidesState);
  const astronomy = usableData(astronomyState);
  const weather = usableData(weatherState);
  const { timeFormat, windUnit, temperatureUnit: tu, tidalWindowHours: hours } = preferences;

  const windows = tides ? tidalWindows(tides.events, hours) : [];
  const days = plannerDays(week, timeZone, { tides, astronomy, weather, windows });
  const heights = days.flatMap((d) => d.curve.map(([, h]) => h));
  const yMin = heights.length ? Math.min(...heights) : 0;
  const yMax = heights.length ? Math.max(...heights) : 1;
  const time = (iso: string) => formatTime(iso, timeZone, timeFormat);

  const pending = [tidesState, astronomyState, weatherState].find(
    (s) => s.status !== "available" && s.status !== "stale",
  );

  const row = (label: ReactNode, cell: (day: PlannerDay) => ReactNode, className?: string) => (
    <tr className="border-b border-rule">
      <th scope="row" className={LABEL}>
        {label}
      </th>
      {days.map((day) => (
        <td
          key={day.date}
          onClick={() => setDate(day.date)}
          className={cn(
            "cursor-pointer px-2 py-1.5 align-top text-[12px] tabular-nums text-ink",
            day.date === date && "bg-accent-soft/50",
            className,
          )}
        >
          {cell(day)}
        </td>
      ))}
    </tr>
  );

  return (
    <ReportSection
      id="weekly-planner"
      title="Weekly planner"
      aside={
        <span className="flex items-center text-xs text-ink-muted">
          Select a day to show it above.
          <span className="ml-3 inline-flex items-center gap-1">
            <span aria-hidden className="inline-block size-1.5 rounded-full bg-tide" />
            Period overlaps your ±{hours} h tidal window
          </span>
        </span>
      }
      footer={
        <DataSourceLine
          items={[
            { label: "Tides", state: tidesState },
            { label: "Fishing periods", state: astronomyState },
            { label: "Weather", state: weatherState },
          ]}
        />
      }
    >
      {week.length === 0 ? (
        <div aria-hidden className="h-[480px] rounded-sm bg-surface-sunken/60" />
      ) : (
        <>
          {pending && (
            <div className="mb-2">
              <SectionMessage state={pending} loadingText="Loading forecast data…" />
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] table-fixed border-collapse">
              <caption className="sr-only">Seven-day comparison. Each column is one day.</caption>
              <colgroup>
                <col className="w-[112px]" />
                {days.map((d) => (
                  <col key={d.date} />
                ))}
              </colgroup>
              <thead>
                <tr className="border-b border-rule-strong">
                  <th scope="col" className={cn(LABEL, "font-normal text-ink-muted")}>
                    <span className="sr-only">Measure</span>
                  </th>
                  {days.map((day, i) => {
                    const selected = day.date === date;
                    return (
                      <th key={day.date} scope="col" className={cn("p-0 text-left", selected && "bg-accent-soft/50")}>
                        <button
                          type="button"
                          aria-pressed={selected}
                          onClick={() => setDate(day.date)}
                          className={cn(
                            "w-full border-t-2 px-2 py-1.5 text-left hover:bg-surface-sunken",
                            selected ? "border-accent" : "border-transparent",
                          )}
                        >
                          <span
                            className={cn("block text-[13px] font-semibold", selected ? "text-accent" : "text-ink")}
                          >
                            {i === 0 ? "Today" : formatLocalDateLabel(day.date, "weekday")}
                          </span>
                          <span className="block text-xs font-normal text-ink-muted">
                            {formatLocalDateLabel(day.date, "short")}
                          </span>
                        </button>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {row("Weather", (d) =>
                  d.weather ? (
                    <span className="flex items-center gap-1.5">
                      <WeatherIcon
                        condition={d.weather.condition}
                        daylight
                        className="size-4 shrink-0 text-ink-secondary"
                      />
                      <span className="truncate text-ink-secondary">{WEATHER_LABELS[d.weather.condition]}</span>
                    </span>
                  ) : (
                    "—"
                  ),
                )}
                {row(`High / low °${tu}`, (d) =>
                  d.weather ? (
                    <>
                      <span className="font-medium">{formatTemperatureValue(d.weather.highC, tu)}°</span>
                      <span className="text-ink-muted"> / {formatTemperatureValue(d.weather.lowC, tu)}°</span>
                    </>
                  ) : (
                    "—"
                  ),
                )}
                {row(
                  "Tide",
                  (d) => (d.curve.length ? <MiniTide day={d} windows={windows} yMin={yMin} yMax={yMax} /> : "—"),
                  "px-0",
                )}
                {row("High tides", (d) =>
                  d.highs.length
                    ? d.highs.map((e) => (
                        <span key={e.time} className="block">
                          {time(e.time)}
                        </span>
                      ))
                    : "—",
                )}
                {row("Low tides", (d) =>
                  d.lows.length
                    ? d.lows.map((e) => (
                        <span key={e.time} className="block">
                          {time(e.time)}
                        </span>
                      ))
                    : "—",
                )}
                {row("Major periods", (d) => (
                  <Periods items={d.majors} timeZone={timeZone} timeFormat={timeFormat} />
                ))}
                {row("Minor periods", (d) => (
                  <Periods items={d.minors} timeZone={timeZone} timeFormat={timeFormat} />
                ))}
                {row(`Wind ${WIND_UNIT_LABELS[windUnit]}`, (d) =>
                  d.weather ? (
                    <span className="font-medium">{formatWindValue(d.weather.windSpeedMaxMs, windUnit)}</span>
                  ) : (
                    "—"
                  ),
                )}
                {row("Gusts", (d) =>
                  d.weather?.windGustMaxMs != null ? formatWindValue(d.weather.windGustMaxMs, windUnit) : "—",
                )}
                {row("Wind from", (d) =>
                  d.weather ? (
                    <span className="flex items-center gap-1">
                      <ArrowUp
                        aria-hidden
                        className="size-3.5 text-wind"
                        strokeWidth={2.25}
                        style={{ transform: `rotate(${d.weather.prevailingWindFromDeg + 180}deg)` }}
                      />
                      {compassPoint(d.weather.prevailingWindFromDeg)}
                    </span>
                  ) : (
                    "—"
                  ),
                )}
                {row("Precipitation", (d) => (d.weather ? formatPercent(d.weather.precipProbabilityMax) : "—"))}
                {row("Sunrise / sunset", (d) =>
                  d.astronomy?.sunrise && d.astronomy.sunset ? (
                    <span className="text-ink-secondary">
                      {time(d.astronomy.sunrise)}
                      <span className="block">{time(d.astronomy.sunset)}</span>
                    </span>
                  ) : (
                    "—"
                  ),
                )}
              </tbody>
            </table>
          </div>
          <p className="mt-1.5 text-xs text-ink-muted">
            Wind and gusts are daily maximums; precipitation is the highest hourly chance. Days are listed for
            comparison only, without a ranking.
          </p>
        </>
      )}
    </ReportSection>
  );
}

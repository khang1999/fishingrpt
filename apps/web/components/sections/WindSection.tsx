"use client";

import { ArrowUp } from "lucide-react";
import dynamic from "next/dynamic";

import { DataSourceLine } from "@/components/status/DataSourceLine";
import { useMeaningfulView } from "@/components/analytics/useMeaningfulView";
import { SectionMessage } from "@/components/status/SectionMessage";
import { coverageNote, isRemainingDay } from "@/lib/forecast/coverage";
import { hourlyInRange } from "@/lib/forecast/day";
import { useReportDate } from "@/lib/forecast/report-date";
import { hourSource } from "@/components/forecast/forecast-tooltip";
import { representativeHour } from "@/lib/forecast/tables";
import { compassPoint } from "@/lib/format/direction";
import { formatLocalDateLabel, formatTime } from "@/lib/format/time";
import { DASH, formatWind, formatWindValue } from "@/lib/format/units";
import { usableData } from "@/lib/hooks/dataset-state";
import { useWeather } from "@/lib/hooks/forecast";
import { usePreferences } from "@/lib/prefs/PreferencesProvider";
import { cn } from "@/lib/utils";

import { ReportSection, ScrollRegion, SubHeading } from "./ReportSection";
import { WindCompass } from "./WindCompass";
import { WIND_CHART_GUTTER, WIND_CHART_HEIGHT } from "./wind-layout";

const WindForecastChart = dynamic(() => import("./WindForecastChart"), {
  ssr: false,
  loading: () => <div aria-hidden style={{ height: WIND_CHART_HEIGHT }} />,
});

function Arrow({ fromDeg, className }: { fromDeg: number | null; className?: string }) {
  if (fromDeg === null) return <span aria-hidden className="text-ink-muted">{DASH}</span>;
  return (
    <ArrowUp
      aria-hidden
      className={cn("size-3.5 text-wind", className)}
      strokeWidth={2.25}
      style={{ transform: `rotate(${fromDeg + 180}deg)` }}
    />
  );
}

export function WindSection() {
  const { range, now, isToday, timeZone, week, date, setDate } = useReportDate();
  const { preferences, appearance } = usePreferences();
  const state = useWeather();
  const weather = usableData(state);
  const { windUnit: unit, timeFormat } = preferences;

  const hours = weather && range ? hourlyInRange(weather.hourly, range) : [];
  const viewRef = useMeaningfulView(Boolean(weather && range), "wind_forecast_viewed", "wind");
  const mixed = hours.some((h) => h.basis === "observed");
  const focus = representativeHour(hours, isToday ? now : null);
  const daily = weather ? week.map((d) => weather.daily.find((w) => w.date === d) ?? null) : [];

  return (
    <ReportSection
      id="wind"
      sectionRef={viewRef}
      title="Wind"
      aside={<span className="text-xs text-ink-muted">Arrows point the way the wind blows</span>}
      footer={<DataSourceLine items={[{ label: "Wind", state }]} />}
    >
      {!weather || !range ? (
        <div className="flex h-[340px] items-center justify-center rounded-sm bg-surface-sunken/60">
          <SectionMessage state={state} loadingText="Loading wind forecast…" />
        </div>
      ) : (
        <div className="space-y-5">
          <div className="flex flex-col gap-5 md:flex-row">
            <div className="flex shrink-0 items-center gap-4 md:w-[260px] md:flex-col md:items-start">
              {focus && focus.windFromDeg !== null && <WindCompass fromDeg={focus.windFromDeg} />}
              {focus && (
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[13px] tabular-nums">
                  <dt className="col-span-2 text-xs text-ink-muted">
                    {isToday ? "Now" : `Peak hour, ${formatTime(focus.time, timeZone, timeFormat)}`} · {hourSource(focus, timeZone, timeFormat)}
                  </dt>
                  <dt className="text-ink-secondary">Sustained</dt>
                  <dd className="font-semibold text-ink">{formatWind(focus.windSpeedMs, unit)}</dd>
                  <dt className="text-ink-secondary">Gusts</dt>
                  <dd className="text-ink">{formatWind(focus.windGustMs, unit)}</dd>
                  <dt className="text-ink-secondary">From</dt>
                  <dd className="text-ink">
                    {focus.windFromDeg === null
                      ? DASH
                      : `${compassPoint(focus.windFromDeg)} (${Math.round(focus.windFromDeg)}°)`}
                  </dd>
                </dl>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-4 text-xs text-ink-secondary">
                <span className="flex items-center gap-1.5">
                  <span aria-hidden className="inline-block h-0.5 w-4 bg-wind" />
                  Sustained
                </span>
                <span className="flex items-center gap-1.5">
                  <span aria-hidden className="inline-block w-4 border-t-[1.5px] border-dashed border-wind" />
                  Gusts
                </span>
                {mixed && <span className="text-ink-muted">Solid lines are measured, dashed are forecast</span>}
              </div>
              <WindForecastChart
                hours={hours}
                range={range}
                now={isToday ? now : null}
                timeZone={timeZone}
                windUnit={unit}
                timeFormat={timeFormat}
                appearance={appearance}
              />
              <div style={{ paddingLeft: WIND_CHART_GUTTER.left, paddingRight: WIND_CHART_GUTTER.right }}>
                <div aria-hidden className="relative h-8 text-[10px] text-ink-muted">
                  {hours
                    .filter((_, i) => i % 2 === 1)
                    .map((h) => (
                      <span
                        key={h.time}
                        className="absolute top-0 flex -translate-x-1/2 flex-col items-center gap-0.5"
                        style={{ left: `${((Date.parse(h.time) - range.start) / (range.end - range.start)) * 100}%` }}
                      >
                        <Arrow fromDeg={h.windFromDeg} />
                        {h.windFromDeg === null ? "" : compassPoint(h.windFromDeg)}
                      </span>
                    ))}
                </div>
              </div>
            </div>
          </div>

          <div>
            <SubHeading>Next 7 days</SubHeading>
            <ScrollRegion label="Seven-day wind forecast" className="mt-1.5">
              <ul className="grid min-w-[560px] grid-cols-7 divide-x divide-rule border-y border-rule">
                {week.map((d, i) => {
                  const day = daily[i];
                  const selected = d === date;
                  return (
                    <li key={d}>
                      <button
                        type="button"
                        onClick={() => setDate(d)}
                        aria-current={selected ? "date" : undefined}
                        className={cn(
                          "h-full w-full px-2 py-2 text-left text-[13px] tabular-nums hover:bg-surface-sunken",
                          selected && "bg-accent-soft/60",
                        )}
                      >
                        <span className="block text-xs text-ink-muted">
                          {i === 0 ? "Today" : formatLocalDateLabel(d, "weekday")}
                          {isRemainingDay(day) && <> · {coverageNote(day, timeZone, timeFormat)}</>}
                        </span>
                        {day ? (
                          <>
                            <span className="mt-0.5 flex items-center gap-1 font-medium text-ink">
                              <Arrow fromDeg={day.prevailingWindFromDeg} />
                              {formatWindValue(day.windSpeedMaxMs, unit)}
                              <span className="font-normal text-ink-muted">
                                {day.windGustMaxMs === null ? "" : `G${formatWindValue(day.windGustMaxMs, unit)}`}
                              </span>
                            </span>
                            <span className="block text-xs text-ink-secondary">
                              {day.prevailingWindFromDeg === null ? DASH : compassPoint(day.prevailingWindFromDeg)}
                            </span>
                          </>
                        ) : (
                          <span className="block text-xs text-ink-muted">No forecast</span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </ScrollRegion>
            <p className="mt-1 text-xs text-ink-muted">
              Daily maximum sustained wind and gusts (G), with the prevailing direction it comes from. {mixed
                ? "Today combines the hours measured so far with the forecast for the rest."
                : "Today covers only the hours still ahead."}
            </p>
          </div>
        </div>
      )}
    </ReportSection>
  );
}

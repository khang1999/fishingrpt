"use client";

import { hourSource } from "@/components/forecast/forecast-tooltip";
import { WeatherIcon } from "@/components/forecast/WeatherIcon";
import { DataSourceLine } from "@/components/status/DataSourceLine";
import { useMeaningfulView } from "@/components/analytics/useMeaningfulView";
import { SectionMessage } from "@/components/status/SectionMessage";
import { coverageNote, isRemainingDay } from "@/lib/forecast/coverage";
import { astronomyFor, hourlyInRange, isDaylight } from "@/lib/forecast/day";
import { useReportDate } from "@/lib/forecast/report-date";
import { WEATHER_LABELS } from "@/lib/format/labels";
import { formatHourTick, formatTime } from "@/lib/format/time";
import {
  DASH,
  formatPercent,
  formatPressure,
  formatPressureValue,
  formatTemperature,
  formatTemperatureValue,
  pressureUnitFor,
} from "@/lib/format/units";
import { usableData } from "@/lib/hooks/dataset-state";
import { useAstronomy, useWeather } from "@/lib/hooks/forecast";
import { usePreferences } from "@/lib/prefs/PreferencesProvider";
import type { HourlyWeather, WeatherCondition } from "@/lib/types";
import { cn } from "@/lib/utils";

import { ReportSection, ScrollRegion } from "./ReportSection";

const ROW_LABEL = "sticky left-0 z-10 bg-surface pr-3 text-left text-xs font-medium text-ink-secondary";

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="py-2 sm:px-4 sm:first:pl-0">
      <dt className="text-xs text-ink-muted">{label}</dt>
      <dd className="mt-0.5 text-[15px] font-medium tabular-nums text-ink">{value}</dd>
    </div>
  );
}

/** The sky icon, or a dash for an observed hour whose station reported no sky condition. */
function Sky({ condition, daylight, className }: { condition: WeatherCondition | null; daylight: boolean; className: string }) {
  if (condition === null) return <span aria-hidden className="text-ink-muted">{DASH}</span>;
  return <WeatherIcon condition={condition} daylight={daylight} className={className} />;
}

const conditionLabel = (condition: WeatherCondition | null) => (condition ? WEATHER_LABELS[condition] : DASH);

export function WeatherSection() {
  const { range, now, isToday, timeZone, date } = useReportDate();
  const { preferences } = usePreferences();
  const state = useWeather();
  const weather = usableData(state);
  const astronomy = usableData(useAstronomy());
  const { temperatureUnit: tu, timeFormat } = preferences;
  const pu = pressureUnitFor(tu);

  const hours = weather && range ? hourlyInRange(weather.hourly, range) : [];
  const viewRef = useMeaningfulView(Boolean(weather && range), "weather_forecast_viewed", "weather");
  const day = astronomy && date ? astronomyFor(astronomy.days, date) : null;
  const daily = weather && date ? (weather.daily.find((d) => d.date === date) ?? null) : null;
  const current: HourlyWeather | null =
    isToday && now !== null
      ? (hours.find((h) => now >= Date.parse(h.time) && now < Date.parse(h.time) + 3_600_000) ?? null)
      : null;

  const mixed = hours.some((h) => h.basis === "observed");
  const optional = (v: number | null, f: (v: number) => string) => (v === null ? "—" : f(v));

  return (
    <ReportSection id="weather" sectionRef={viewRef} title="Weather" footer={<DataSourceLine items={[{ label: "Weather", state }]} />}>
      {!weather || !range ? (
        <div className="flex h-[300px] items-center justify-center rounded-sm bg-surface-sunken/60">
          <SectionMessage state={state} loadingText="Loading weather forecast…" />
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-x-2">
            {current ? (
              <>
                <div className="flex items-center gap-2 pr-4">
                  <Sky
                    condition={current.condition}
                    daylight={isDaylight(day, now ?? 0)}
                    className="size-6 text-ink-secondary"
                  />
                  <div>
                    <div className="text-xl font-semibold tabular-nums text-ink">
                      {formatTemperature(current.temperatureC, tu)}
                    </div>
                    <div className="text-xs text-ink-secondary">
                      {conditionLabel(current.condition)} · {hourSource(current, timeZone, timeFormat)} for{" "}
                      {formatTime(current.time, timeZone, timeFormat)}
                    </div>
                  </div>
                </div>
                <dl className="grid grid-cols-3 gap-x-4 sm:flex sm:flex-wrap sm:gap-x-0 sm:divide-x sm:divide-rule">
                  <Stat label="Feels like" value={optional(current.feelsLikeC, (v) => formatTemperature(v, tu))} />
                  <Stat label="Precipitation" value={formatPercent(current.precipProbability)} />
                  {isRemainingDay(daily) && (
                    <>
                      <Stat
                        label={`Rest of today, ${coverageNote(daily, timeZone, timeFormat)}`}
                        value={`${formatTemperatureValue(daily.lowC, tu)}–${formatTemperature(daily.highC, tu)}`}
                      />
                      <Stat label="Precipitation, rest of today" value={formatPercent(daily.precipProbabilityMax)} />
                    </>
                  )}
                  <Stat label="Cloud cover" value={optional(current.cloudCover, formatPercent)} />
                  <Stat label="Humidity" value={optional(current.humidity, formatPercent)} />
                  <Stat label="Pressure" value={optional(current.pressureHpa, (v) => formatPressure(v, pu))} />
                </dl>
              </>
            ) : (
              daily && (
                <>
                  <div className="flex items-center gap-2 pr-4">
                    <Sky condition={daily.condition} daylight className="size-6 text-ink-secondary" />
                    <div>
                      <div className="text-xl font-semibold tabular-nums text-ink">
                        {formatTemperature(daily.highC, tu)}
                        <span className="text-ink-muted"> / {formatTemperature(daily.lowC, tu)}</span>
                      </div>
                      <div className="text-xs text-ink-secondary">
                        {conditionLabel(daily.condition)} · {daily.basis === "forecast" ? "daily forecast" : "measured and forecast"}
                      </div>
                    </div>
                  </div>
                  <dl className="flex flex-wrap sm:divide-x sm:divide-rule">
                    <Stat label="Precipitation, max" value={formatPercent(daily.precipProbabilityMax)} />
                  </dl>
                </>
              )
            )}
          </div>

          <ScrollRegion label="Hourly weather forecast">
            <table className="w-full min-w-[920px] border-collapse text-[12px] tabular-nums">
              <caption className="sr-only">
                Hourly weather{mixed ? ", measured so far and forecast after" : " forecast"}
              </caption>
              <thead>
                <tr className="border-b border-rule-strong">
                  <th scope="row" className={cn(ROW_LABEL, "w-[84px] py-1.5 font-normal text-ink-muted")}>
                    Time
                  </th>
                  {hours.map((h) => (
                    <th
                      key={h.time}
                      scope="col"
                      className={cn(
                        "py-1.5 text-center text-[11px] font-normal text-ink-muted",
                        mixed && "border-t-2",
                        mixed && (h.basis === "observed" ? "border-solid border-ink-secondary" : "border-dashed border-ink-muted"),
                        current?.time === h.time && "bg-accent-soft font-medium text-accent",
                      )}
                    >
                      {formatHourTick(h.time, timeZone, timeFormat)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="[&>tr]:border-b [&>tr]:border-rule">
                <tr>
                  <th scope="row" className={cn(ROW_LABEL, "py-1.5")}>
                    Sky
                  </th>
                  {hours.map((h) => (
                    <td key={h.time} className="py-1.5 text-center" title={conditionLabel(h.condition)}>
                      <Sky
                        condition={h.condition}
                        daylight={isDaylight(day, Date.parse(h.time) + 1_800_000)}
                        className="mx-auto size-4 text-ink-secondary"
                      />
                      <span className="sr-only">{conditionLabel(h.condition)}</span>
                    </td>
                  ))}
                </tr>
                <tr>
                  <th scope="row" className={cn(ROW_LABEL, "py-1.5")}>
                    Temp °{tu}
                  </th>
                  {hours.map((h) => (
                    <td key={h.time} className="py-1.5 text-center font-medium text-ink">
                      {h.temperatureC === null ? DASH : `${formatTemperatureValue(h.temperatureC, tu)}°`}
                    </td>
                  ))}
                </tr>
                <tr>
                  <th scope="row" className={cn(ROW_LABEL, "py-1.5")}>
                    Feels like
                  </th>
                  {hours.map((h) => (
                    <td key={h.time} className="py-1.5 text-center text-ink-secondary">
                      {h.feelsLikeC === null ? "—" : `${formatTemperatureValue(h.feelsLikeC, tu)}°`}
                    </td>
                  ))}
                </tr>
                <tr>
                  <th scope="row" className={cn(ROW_LABEL, "py-1.5")}>
                    Precip
                  </th>
                  {hours.map((h) => (
                    <td key={h.time} className="px-0.5 py-1.5 text-center">
                      <div aria-hidden className="mx-auto mb-0.5 flex h-4 w-2.5 items-end bg-surface-sunken">
                        <div
                          className="w-full bg-tide"
                          style={{ height: `${Math.round((h.precipProbability ?? 0) * 100)}%` }}
                        />
                      </div>
                      <span className={h.precipProbability !== null && h.precipProbability >= 0.3 ? "font-medium text-ink" : "text-ink-muted"}>
                        {formatPercent(h.precipProbability)}
                      </span>
                    </td>
                  ))}
                </tr>
                <tr>
                  <th scope="row" className={cn(ROW_LABEL, "py-1.5")}>
                    Cloud
                  </th>
                  {hours.map((h) => (
                    <td key={h.time} className="py-1.5 text-center text-ink-secondary">
                      {optional(h.cloudCover, formatPercent)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <th scope="row" className={cn(ROW_LABEL, "py-1.5")}>
                    Humidity
                  </th>
                  {hours.map((h) => (
                    <td key={h.time} className="py-1.5 text-center text-ink-secondary">
                      {optional(h.humidity, formatPercent)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <th scope="row" className={cn(ROW_LABEL, "py-1.5")}>
                    Pressure {pu}
                  </th>
                  {hours.map((h) => (
                    <td key={h.time} className="py-1.5 text-center text-ink-secondary">
                      {optional(h.pressureHpa, (v) => formatPressureValue(v, pu))}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </ScrollRegion>
        </div>
      )}
    </ReportSection>
  );
}

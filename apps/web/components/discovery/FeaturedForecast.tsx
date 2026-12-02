"use client";

import { ArrowRight, ArrowUp } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { MiniTideCurve } from "@/components/forecast/MiniTideCurve";
import { WeatherIcon } from "@/components/forecast/WeatherIcon";
import { DemonstrationDataIndicator } from "@/components/status/DemonstrationDataIndicator";
import { FEATURED_SPOT_ID, getSpot, spotContext, spotPath } from "@/lib/catalog";
import {
  astronomyFor,
  eventsInRange,
  hourAt,
  isDaylight,
  periodsInRange,
  tidalWindows,
  tideSeries,
} from "@/lib/forecast/day";
import { ReportDateProvider, useReportDate } from "@/lib/forecast/report-date";
import { compassPoint } from "@/lib/format/direction";
import { WEATHER_LABELS } from "@/lib/format/labels";
import { formatHourTick, formatLocalDateLabel, formatTime, formatTimeRange } from "@/lib/format/time";
import { formatPercent, formatTemperature, formatWind } from "@/lib/format/units";
import { usableData } from "@/lib/hooks/dataset-state";
import { ForecastProvider, useAstronomy, useTides, useWeather } from "@/lib/hooks/forecast";
import { usePreferences } from "@/lib/prefs/PreferencesProvider";
import type { Spot } from "@/lib/types";

const PREVIEW_HEIGHT = 236;

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[108px_1fr] gap-3 border-b border-rule py-1.5 text-[13px] tabular-nums">
      <dt className="text-ink-secondary">{label}</dt>
      <dd className="text-ink">{children}</dd>
    </div>
  );
}

function Preview({ spot }: { spot: Spot }) {
  const { range, now, today, timeZone } = useReportDate();
  const { preferences } = usePreferences();
  const tidesState = useTides();
  const astronomyState = useAstronomy();
  const weatherState = useWeather();
  const tides = usableData(tidesState);
  const astronomy = usableData(astronomyState);
  const weather = usableData(weatherState);
  const { timeFormat, windUnit, temperatureUnit, tidalWindowHours } = preferences;

  // Without a usable forecast the preview is omitted rather than shown half-empty
  const failed = [tidesState, astronomyState, weatherState].some(
    (s) => s.status === "error" || s.status === "unavailable",
  );
  if (failed) return null;

  const ready = tides && astronomy && weather && range && now !== null && today;
  const t = (iso: string) => formatTime(iso, timeZone, timeFormat);

  return (
    <section aria-labelledby="featured-forecast-heading" className="mt-10">
      <div className="flex items-baseline justify-between border-b border-rule pb-2">
        <h2
          id="featured-forecast-heading"
          className="text-[11px] font-medium uppercase tracking-[0.06em] text-ink-muted"
        >
          Featured location
        </h2>
        <DemonstrationDataIndicator />
      </div>

      {!ready ? (
        <div aria-hidden className="mt-3 rounded-sm bg-surface-sunken/60" style={{ height: PREVIEW_HEIGHT }} />
      ) : (
        (() => {
          const events = eventsInRange(tides.events, range);
          const highs = events.filter((e) => e.type === "high");
          const lows = events.filter((e) => e.type === "low");
          const periods = periodsInRange(astronomy.solunar, range);
          const majors = periods.filter((p) => p.type === "major");
          const minors = periods.filter((p) => p.type === "minor");
          const hour = hourAt(weather.hourly, now);
          const day = astronomyFor(astronomy.days, today);
          const points = tideSeries(tides.curve, range);
          const heights = points.map(([, h]) => h);
          const daily = weather.daily.find((d) => d.date === today);
          return (
            <div className="mt-3" style={{ minHeight: PREVIEW_HEIGHT }}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                <p>
                  <Link href={spotPath(spot)} className="text-[17px] font-semibold text-ink hover:underline">
                    {spot.name}
                  </Link>
                  <span className="ml-2 text-[13px] text-ink-secondary">{spotContext(spot)}</span>
                </p>
                <p className="text-[13px] text-ink-muted">Today, {formatLocalDateLabel(today, "short")}</p>
              </div>

              <div className="mt-3 grid gap-x-8 gap-y-4 md:grid-cols-[1fr_minmax(0,340px)]">
                <div>
                  <MiniTideCurve
                    points={points}
                    range={range}
                    yMin={Math.min(...heights)}
                    yMax={Math.max(...heights)}
                    windows={tidalWindows(tides.events, tidalWindowHours)}
                    events={events}
                    now={now}
                    filled
                    className="h-28 border-b border-rule"
                  />
                  <div aria-hidden className="relative mt-1 h-4 text-[11px] text-ink-muted">
                    {[6, 12, 18].map((h) => (
                      <span key={h} className="absolute -translate-x-1/2" style={{ left: `${(h / 24) * 100}%` }}>
                        {formatHourTick(range.start + h * 3_600_000, timeZone, timeFormat)}
                      </span>
                    ))}
                  </div>
                  <div className="relative mt-2 h-2.5" aria-hidden>
                    {periods.map((p) => {
                      const s = Math.max(Date.parse(p.start), range.start);
                      const e = Math.min(Date.parse(p.end), range.end);
                      const major = p.type === "major";
                      return (
                        <span
                          key={p.start}
                          className={
                            major
                              ? "absolute inset-y-0 rounded-[1px] bg-solunar-major"
                              : "absolute inset-y-0.5 rounded-[1px] bg-solunar-minor"
                          }
                          style={{
                            left: `${((s - range.start) / (range.end - range.start)) * 100}%`,
                            width: `${((e - s) / (range.end - range.start)) * 100}%`,
                          }}
                        />
                      );
                    })}
                  </div>
                </div>

                <dl>
                  <Row label="High tides">{highs.map((e) => `${t(e.time)}`).join(", ") || "—"}</Row>
                  <Row label="Low tides">{lows.map((e) => t(e.time)).join(", ") || "—"}</Row>
                  <Row label="Major periods">
                    {majors.map((p) => formatTimeRange(p.start, p.end, timeZone, timeFormat)).join(", ") || "—"}
                  </Row>
                  <Row label="Minor periods">
                    {minors.map((p) => formatTimeRange(p.start, p.end, timeZone, timeFormat)).join(", ") || "—"}
                  </Row>
                  <Row label="Wind now">
                    {hour ? (
                      <span className="inline-flex items-center gap-1">
                        {hour.windFromDeg !== null && (
                          <ArrowUp
                            aria-hidden
                            className="size-3.5 text-wind"
                            strokeWidth={2.25}
                            style={{ transform: `rotate(${hour.windFromDeg + 180}deg)` }}
                          />
                        )}
                        {formatWind(hour.windSpeedMs, windUnit)}
                        {hour.windFromDeg !== null && <> from {compassPoint(hour.windFromDeg)}</>}
                        {hour.windGustMs !== null && (
                          <span className="text-ink-muted">, gusts {formatWind(hour.windGustMs, windUnit)}</span>
                        )}
                      </span>
                    ) : (
                      "—"
                    )}
                  </Row>
                  <Row label="Weather">
                    {hour ? (
                      <span className="inline-flex items-center gap-1.5">
                        {hour.condition && (
                          <WeatherIcon
                            condition={hour.condition}
                            daylight={isDaylight(day, now)}
                            className="size-4 text-ink-secondary"
                          />
                        )}
                        {formatTemperature(hour.temperatureC, temperatureUnit)}{" "}
                        {hour.condition ? WEATHER_LABELS[hour.condition].toLowerCase() : ""}
                        <span className="text-ink-muted">· precip {formatPercent(daily ? daily.precipProbabilityMax : hour.precipProbability)}</span>
                      </span>
                    ) : (
                      "—"
                    )}
                  </Row>
                </dl>
              </div>

              <Link
                href={spotPath(spot)}
                className="mt-3 inline-flex items-center gap-1 text-[13px] font-medium text-accent hover:underline"
              >
                Open the full {spot.name} forecast
                <ArrowRight aria-hidden className="size-3.5" strokeWidth={1.75} />
              </Link>
            </div>
          );
        })()
      )}
    </section>
  );
}

/** A real forecast preview for the featured location, clearly labeled as featured rather than nearby. */
export function FeaturedForecast() {
  const spot = getSpot(FEATURED_SPOT_ID);
  if (!spot) return null;
  return (
    <ForecastProvider spotId={spot.id}>
      <ReportDateProvider timeZone={spot.timezone}>
        <Preview spot={spot} />
      </ReportDateProvider>
    </ForecastProvider>
  );
}

"use client";

import dynamic from "next/dynamic";

import { DataSourceLine } from "@/components/status/DataSourceLine";
import { useReportDate } from "@/lib/forecast/report-date";
import { formatLocalDateLabel, formatTimeZoneName } from "@/lib/format/time";
import { useAstronomy, useTides, useWeather } from "@/lib/hooks/forecast";
import { usePreferences } from "@/lib/prefs/PreferencesProvider";

import { CHART_HEIGHT } from "./chart-layout";
import { TidalWindowControl } from "./TidalWindowControl";

function ChartSkeleton() {
  return <div aria-hidden className="rounded-sm bg-surface-sunken/60" style={{ height: CHART_HEIGHT }} />;
}

const IntegratedForecastChart = dynamic(() => import("./IntegratedForecastChart"), {
  ssr: false,
  loading: ChartSkeleton,
});

function Swatch({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return (
    <span aria-hidden className={`inline-block size-2.5 shrink-0 rounded-[1px] ${className ?? ""}`} style={style} />
  );
}

function Legend() {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-secondary">
      <li className="flex items-center gap-1.5">
        <span aria-hidden className="inline-block h-0.5 w-3.5 bg-tide" />
        Predicted tide
      </li>
      <li className="flex items-center gap-1.5">
        <Swatch
          style={{
            background: "color-mix(in srgb, var(--tide) 16%, transparent)",
          }}
        />
        High-tide window
      </li>
      <li className="flex items-center gap-1.5">
        <Swatch
          style={{
            background: "color-mix(in srgb, var(--tide) 7%, transparent)",
            outline: "1px solid var(--rule)",
          }}
        />
        Low-tide window
      </li>
      <li className="flex items-center gap-1.5">
        <Swatch className="bg-solunar-major" />
        Major period
      </li>
      <li className="flex items-center gap-1.5">
        <Swatch className="h-1.5 bg-solunar-minor" />
        Minor period
      </li>
      <li>Wind arrows point the way the wind blows; letters give the direction it comes from.</li>
    </ul>
  );
}

/** Tides, tidal windows, fishing periods, wind and weather on one shared time axis. */
export function IntegratedForecast({ timeZone }: { timeZone: string }) {
  const { date, range, now, isToday } = useReportDate();
  const { preferences, appearance } = usePreferences();
  const tides = useTides();
  const astronomy = useAstronomy();
  const weather = useWeather();

  return (
    <section aria-labelledby="integrated-forecast-heading" className="mt-5">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <h2 id="integrated-forecast-heading" className="text-[15px] font-semibold text-ink">
          {date
            ? isToday
              ? `Today, ${formatLocalDateLabel(date, "short")}`
              : formatLocalDateLabel(date, "long")
            : "Today"}
        </h2>
        <TidalWindowControl />
      </div>
      <div className="mt-2">
        <Legend />
      </div>
      <div className="mt-3">
        {date && range ? (
          <IntegratedForecastChart
            date={date}
            timeZone={timeZone}
            range={range}
            now={isToday ? now : null}
            tides={tides}
            astronomy={astronomy}
            weather={weather}
            windowHours={preferences.tidalWindowHours}
            heightUnit={preferences.heightUnit}
            windUnit={preferences.windUnit}
            temperatureUnit={preferences.temperatureUnit}
            timeFormat={preferences.timeFormat}
            appearance={appearance}
          />
        ) : (
          <ChartSkeleton />
        )}
      </div>
      <div className="mt-2">
        <DataSourceLine
          items={[
            { label: "Tides", state: tides, extra: "heights above MLLW" },
            { label: "Fishing periods", state: astronomy },
            { label: "Wind and weather", state: weather },
          ]}
          suffix={now !== null ? `Times in ${formatTimeZoneName(timeZone, now)}` : undefined}
        />
      </div>
    </section>
  );
}

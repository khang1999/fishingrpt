"use client";

import dynamic from "next/dynamic";
import { useCallback, useRef, useState, type ReactNode } from "react";

import { FishIcon } from "@/components/activity/FishActivityRating";
import { ForecastMetaRow } from "@/components/status/ForecastMetaRow";
import { useLocationScope } from "@/lib/analytics/location-scope";
import { locationProperties } from "@/lib/analytics/properties";
import { shouldEmit, track } from "@/lib/analytics/track";
import { ACTIVITY_LABELS, ACTIVITY_LEVELS } from "@/lib/activity/engine";
import { hourlyInRange } from "@/lib/forecast/day";
import { useActivityModel } from "@/lib/activity/useActivityModel";
import { usableData } from "@/lib/hooks/dataset-state";
import { useReportDate } from "@/lib/forecast/report-date";
import { formatLocalDateLabel } from "@/lib/format/time";
import { useAstronomy, useTides, useWeather } from "@/lib/hooks/forecast";
import { usePreferences } from "@/lib/prefs/PreferencesProvider";

import { READOUT_HEIGHT } from "./chart-layout";
import { TidalWindowControl } from "./TidalWindowControl";

function ChartSkeleton() {
  return (
    <div>
      <div aria-hidden className="h-[452px] rounded-sm bg-surface-sunken/60 sm:h-[515px]" />
      <div style={{ height: READOUT_HEIGHT }} />
    </div>
  );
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

const toggleClass =
  "flex items-center gap-x-3.5 gap-y-1 rounded-sm px-1 -mx-1 hover:text-ink aria-[pressed=false]:opacity-45 aria-[pressed=false]:[&_.label]:line-through";

/** The legend doubles as layer toggles for the shading that can crowd the tide curve. */
function Legend({
  showWindows,
  showNight,
  hasObserved,
  hasUnavailable,
  onToggleWindows,
  onToggleNight,
}: {
  hasObserved: boolean;
  hasUnavailable: boolean;
  showWindows: boolean;
  showNight: boolean;
  onToggleWindows: () => void;
  onToggleNight: () => void;
}) {
  return (
    <ul className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[11px] leading-4 text-ink-secondary md:text-xs">
      <li className="flex items-center gap-1.5">
        <span aria-hidden className="inline-block h-[3px] w-3.5 rounded-full bg-tide" />
        Predicted tide
      </li>
      <li>
        <button
          type="button"
          aria-pressed={showWindows}
          onClick={onToggleWindows}
          title={showWindows ? "Hide tidal windows" : "Show tidal windows"}
          className={toggleClass}
        >
          <span className="flex items-center gap-1.5">
            <Swatch style={{ background: "color-mix(in srgb, var(--tide) 16%, transparent)" }} />
            <span className="label">High-tide window</span>
          </span>
          <span className="flex items-center gap-1.5">
            <Swatch
              style={{
                background: "color-mix(in srgb, var(--tide) 7%, transparent)",
                outline: "1px solid var(--rule)",
              }}
            />
            <span className="label">Low-tide window</span>
          </span>
        </button>
      </li>
      <li className="flex items-center gap-1.5">
        <Swatch className="bg-solunar-major" />
        Major period
      </li>
      <li className="flex items-center gap-1.5">
        <Swatch className="h-1.5 bg-solunar-minor" />
        Minor period
      </li>
      <li className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
        <span className="text-ink">Best times:</span>
        <span
          aria-hidden
          className="flex gap-0.5 rounded-[2px] px-1 py-0.5"
          style={{ background: "color-mix(in srgb, var(--accent) 18%, transparent)" }}
        >
          <FishIcon active className="h-[7px] w-3.5" />
          <FishIcon active className="h-[7px] w-3.5" />
          <FishIcon active className="h-[7px] w-3.5" />
        </span>
        <span title={ACTIVITY_LEVELS.map((l) => `${l}/4 ${ACTIVITY_LABELS[l]}`).join(", ")}>High</span>
        <span
          aria-hidden
          className="flex gap-0.5 rounded-[2px] px-1 py-0.5"
          style={{ background: "color-mix(in srgb, var(--accent) 34%, transparent)" }}
        >
          <FishIcon active className="h-[7px] w-3.5" />
          <FishIcon active className="h-[7px] w-3.5" />
          <FishIcon active className="h-[7px] w-3.5" />
          <FishIcon active className="h-[7px] w-3.5" />
        </span>
        <span>Peak</span>
        <span>
          The day's strongest windows. Blank is not missing data; each hour's rating is in the readout.
          {hasUnavailable && " A dashed outline means activity could not be rated."}
        </span>
      </li>
      <li>
        <button
          type="button"
          aria-pressed={showNight}
          onClick={onToggleNight}
          title={showNight ? "Hide night shading" : "Show night shading"}
          className={toggleClass}
        >
          <span className="flex items-center gap-1.5">
            <Swatch className="h-1.5" style={{ background: "color-mix(in srgb, var(--ink) 50%, transparent)" }} />
            <span className="label">Night and twilight strip</span>
          </span>
        </button>
      </li>
      {hasObserved && (
        <li className="flex items-center gap-1.5">
          <span aria-hidden className="inline-block w-3.5 border-t-2 border-solid border-ink-secondary" />
          Measured
          <span aria-hidden className="inline-block w-3.5 border-t-2 border-dashed border-ink-muted" />
          Forecast
        </li>
      )}
      <li className="basis-full">
        Wind arrows point the way the wind blows; letters give the direction it comes from. Fishing activity is a
        planning aid from tide, light and moon timing. It ignores weather, does not predict catches and is not a
        safety rating.
      </li>
    </ul>
  );
}

/**
 * Tides, tidal windows, fishing periods, wind and weather on one shared time axis, with the legend directly
 * under it. `children` sit between the legend and the data sources: the day's figures that read against the chart.
 */
export function IntegratedForecast({ timeZone, children }: { timeZone: string; children?: ReactNode }) {
  const { date, range, now, isToday } = useReportDate();
  const { preferences, appearance } = usePreferences();
  const tides = useTides();
  const astronomy = useAstronomy();
  const weather = useWeather();
  const location = useLocationScope();
  const weatherData = usableData(weather);
  const { model: activity } = useActivityModel(timeZone);
  const hasUnavailable = !!range && !!activity && activity.spans(range).some((span) => span.level === null);
  const hasObserved = !!range && !!weatherData && hourlyInRange(weatherData.hourly, range).some((h) => h.basis === "observed");
  const [showWindows, setShowWindows] = useState(true);
  const [showNight, setShowNight] = useState(true);
  const pinnedOnce = useRef(false);
  const onPin = useCallback(() => {
    if (!location || pinnedOnce.current) return;
    pinnedOnce.current = true;
    if (!shouldEmit(`tide_chart_interacted:${location.id}`)) return;
    track("tide_chart_interacted", { ...locationProperties(location), feature_name: "tide_chart" });
  }, [location]);

  return (
    <section aria-labelledby="integrated-forecast-heading" className="mt-4 md:mt-5">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <h2 id="integrated-forecast-heading" className="text-[15px] font-semibold text-ink md:text-lg">
          {date
            ? isToday
              ? `Today, ${formatLocalDateLabel(date, "short")}`
              : formatLocalDateLabel(date, "long")
            : "Today"}
        </h2>
        <div className="max-md:hidden">
          <TidalWindowControl />
        </div>
      </div>
      <div className="mt-1.5">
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
            showWindows={showWindows}
            showNight={showNight}
            onPin={onPin}
          />
        ) : (
          <ChartSkeleton />
        )}
      </div>
      <div className="mt-1 space-y-2">
        {/* On a phone the control joins the legend entries it changes; wide screens keep it in the heading row */}
        <div className="md:hidden">
          <TidalWindowControl />
        </div>
        <Legend
          hasObserved={hasObserved}
          hasUnavailable={hasUnavailable}
          showWindows={showWindows}
          showNight={showNight}
          onToggleWindows={() => setShowWindows((v) => !v)}
          onToggleNight={() => setShowNight((v) => !v)}
        />
      </div>
      {children}
      <div className="mt-3">
        <ForecastMetaRow
          timeZone={timeZone}
          now={now}
          tides={tides}
          items={[
            { label: "Tides", state: tides, extra: "heights above MLLW" },
            { label: "Fishing periods", state: astronomy },
            { label: "Wind and weather", state: weather },
          ]}
        />
      </div>
    </section>
  );
}

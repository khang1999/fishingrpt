"use client";

import { FishActivityRating } from "@/components/activity/FishActivityRating";
import { WeatherIcon } from "@/components/forecast/WeatherIcon";
import { useActivityModel } from "@/lib/activity/useActivityModel";
import { isDaylight, astronomyFor } from "@/lib/forecast/day";
import { useReportDate } from "@/lib/forecast/report-date";
import {
  activityCell,
  bestTimesCell,
  tideCells,
  weatherCells,
  type SummaryCell,
  type SummaryContext,
} from "@/lib/forecast/summary";
import { usableData, type DatasetState } from "@/lib/hooks/dataset-state";
import { useAstronomy, useTides, useWeather } from "@/lib/hooks/forecast";
import { usePreferences } from "@/lib/prefs/PreferencesProvider";
import { cn } from "@/lib/utils";

const CELL = "min-w-0 px-4 py-3.5";
/** Fixed line height so loading, failed and loaded cells are the same size. */
const VALUE = "mt-1 h-8 text-[20px] leading-8 sm:text-[22px] min-[1680px]:text-[24px]";

const PLACEHOLDER_LABELS = {
  activity: ["Fishing activity now", "Best fishing times"],
  tides: ["High tides", "Low tides"],
  weather: ["Peak wind", "Weather now"],
};

function Cell({ cell, daylight }: { cell: SummaryCell; daylight: boolean }) {
  return (
    <div className={CELL}>
      <dt className="truncate text-xs text-ink-muted">{cell.label}</dt>
      <dd
        title={cell.title}
        className={cn(
          VALUE,
          "flex items-center gap-2 truncate font-medium tabular-nums text-ink",
          cell.compact && "text-[16px] sm:text-[17px] min-[1680px]:text-[19px]",
        )}
      >
        {cell.rating ? (
          <FishActivityRating level={cell.rating.level} missing={cell.rating.missing} variant="standard" />
        ) : (
          <>
            {cell.condition && (
              <WeatherIcon
                condition={cell.condition}
                daylight={daylight}
                className="size-5 shrink-0 text-ink-secondary"
              />
            )}
            {cell.value}
          </>
        )}
      </dd>
      {cell.detail && (
        <dd title={cell.title} className="mt-0.5 truncate text-[13px] tabular-nums text-ink-secondary">
          {cell.detail}
        </dd>
      )}
    </div>
  );
}

function PendingCells({ labels, state }: { labels: string[]; state: DatasetState<unknown> }) {
  return labels.map((label, i) => (
    <div key={label} className={CELL}>
      <dt className="truncate text-xs text-ink-muted">{label}</dt>
      {state.status === "loading" ? (
        <>
          {/* Same line heights as a loaded cell, so values arrive without moving the page */}
          <dd aria-hidden className={cn(VALUE, "flex items-center")}>
            <span className="h-5 w-28 rounded-sm bg-surface-sunken" />
          </dd>
          <dd aria-hidden className="mt-0.5 flex h-[19.5px] items-center">
            <span className="h-3 w-20 rounded-sm bg-surface-sunken/70" />
          </dd>
        </>
      ) : (
        <dd className={cn(VALUE, "flex items-center truncate text-[13px] text-ink-muted")}>
          {state.status === "error" && i === 0 ? (
            <button type="button" onClick={state.retry} className="font-medium text-accent hover:underline">
              Couldn&apos;t load · Retry
            </button>
          ) : (
            "Not available"
          )}
        </dd>
      )}
    </div>
  ));
}

/** One continuous strip answering the first planning questions: fishing activity and times, then tides, then wind and weather. */
export function ConditionsSummary({ timeZone }: { timeZone: string }) {
  const { now, date, range, isToday } = useReportDate();
  const { preferences } = usePreferences();
  const tidesState = useTides();
  const astronomyState = useAstronomy();
  const weatherState = useWeather();
  const { model: activity, blocker: activityBlocker } = useActivityModel(timeZone);

  const tides = usableData(tidesState);
  const astronomy = usableData(astronomyState);
  const weather = usableData(weatherState);

  const ctx: SummaryContext | null =
    now !== null && date && range ? { timeZone, date, range, isToday, now, ...preferences } : null;

  const daylight =
    ctx && astronomy
      ? isDaylight(
          astronomyFor(astronomy.days, ctx.date),
          ctx.isToday ? ctx.now : (ctx.range.start + ctx.range.end) / 2,
        )
      : true;
  const loading = { status: "loading" } as const;

  return (
    <dl
      aria-label="Conditions summary"
      className={cn(
        "mt-5 grid grid-cols-2 divide-rule rounded-sm border border-rule bg-surface-muted sm:grid-cols-3 xl:grid-cols-6",
        "[&>*]:border-rule max-xl:[&>*]:border-b xl:divide-x",
      )}
    >
      {ctx && activity ? (
        [activityCell(activity, ctx), bestTimesCell(activity, ctx)].map((c) => (
          <Cell key={c.id} cell={c} daylight={daylight} />
        ))
      ) : (
        <PendingCells labels={PLACEHOLDER_LABELS.activity} state={ctx && activityBlocker ? activityBlocker : loading} />
      )}
      {ctx && tides ? (
        tideCells(tides, ctx).map((c) => <Cell key={c.id} cell={c} daylight={daylight} />)
      ) : (
        <PendingCells labels={PLACEHOLDER_LABELS.tides} state={ctx ? tidesState : loading} />
      )}
      {ctx && weather ? (
        weatherCells(weather, ctx).map((c) => <Cell key={c.id} cell={c} daylight={daylight} />)
      ) : (
        <PendingCells labels={PLACEHOLDER_LABELS.weather} state={ctx ? weatherState : loading} />
      )}
    </dl>
  );
}

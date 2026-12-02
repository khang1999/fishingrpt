"use client";

import { ArrowDownRight, ArrowUpRight, Wind } from "lucide-react";
import type { ReactNode } from "react";

import { FishActivityRating } from "@/components/activity/FishActivityRating";
import { WeatherIcon } from "@/components/forecast/WeatherIcon";
import { useActivityModel } from "@/lib/activity/useActivityModel";
import { isDaylight, astronomyFor } from "@/lib/forecast/day";
import { useReportDate } from "@/lib/forecast/report-date";
import {
  bestTimesCell,
  conditionsNowCell,
  dayRangeCell,
  nextWindowCell,
  outlookCell,
  tideOverviewCells,
  weatherCells,
  type SummaryCell,
  type SummaryContext,
} from "@/lib/forecast/summary";
import { usableData, type DatasetState } from "@/lib/hooks/dataset-state";
import { useAstronomy, useTides, useWeather } from "@/lib/hooks/forecast";
import { usePreferences } from "@/lib/prefs/PreferencesProvider";
import { cn } from "@/lib/utils";

/** Sentence-case labels, one size down from the values they name. */
const LABEL = "truncate text-xs text-ink-muted";
const DETAIL = "line-clamp-2 text-xs leading-4 tabular-nums text-ink-secondary";
const VALUE = "truncate text-base font-semibold leading-6 tabular-nums text-ink";

/** A height such as "2.4 ft" with the number large and the unit small. */
function Figure({ value }: { value: string }) {
  const match = /^([-\u2212]?[\d.,]+)\s*(.*)$/.exec(value);
  if (!match) return <>{value}</>;
  return (
    <>
      {match[1]}
      {match[2] && <span className="ml-1 text-[0.55em] font-semibold">{match[2]}</span>}
    </>
  );
}

/** The two figures in the opening band: the tide as the one large number, the outlook as fish and a word. */
function PrimaryValue({ cell }: { cell: SummaryCell }) {
  if (cell.id === "tide-now") {
    const Trend = cell.trend === "rising" ? ArrowUpRight : ArrowDownRight;
    return (
      <>
        <dd className="text-[28px] font-bold leading-9 tabular-nums text-tide">
          <Figure value={cell.value} />
        </dd>
        {cell.detail && (
          <dd className={cn(DETAIL, "flex items-center gap-1")}>
            {cell.trend && <Trend aria-hidden className="size-3.5 shrink-0" strokeWidth={2} />}
            {cell.detail}
          </dd>
        )}
      </>
    );
  }

  return (
    <>
      {cell.rating && (
        <dd className="flex h-5 items-center">
          <FishActivityRating level={cell.rating.level} missing={cell.rating.missing} variant="standard" showLabel={false} />
        </dd>
      )}
      <dd title={cell.title} className={VALUE}>
        {cell.value}
      </dd>
      {cell.detail && (
        <dd title={cell.title} className={DETAIL}>
          {cell.detail}
        </dd>
      )}
      {cell.note && <dd className="truncate text-xs leading-4 tabular-nums text-ink-muted">{cell.note}</dd>}
    </>
  );
}

function DetailValue({ cell, daylight }: { cell: SummaryCell; daylight: boolean }) {
  const lead: ReactNode =
    cell.id === "wind" ? (
      <Wind aria-hidden className="size-[18px] shrink-0 text-accent" strokeWidth={1.75} />
    ) : cell.condition ? (
      <WeatherIcon condition={cell.condition} daylight={daylight} className="size-5 shrink-0 text-ink-secondary" />
    ) : null;

  return (
    <>
      <dd title={cell.title} className={cn(VALUE, "flex items-center gap-1.5")}>
        {lead}
        <span className="truncate">{cell.value}</span>
      </dd>
      {cell.detail && (
        <dd title={cell.title} className={DETAIL}>
          {cell.detail}
        </dd>
      )}
      {cell.note && <dd className="text-xs leading-4 text-ink-muted">{cell.note}</dd>}
    </>
  );
}

function Pending({
  label,
  state,
  retry,
  tall = false,
}: {
  label: string;
  state: DatasetState<unknown>;
  retry: boolean;
  /** The wide overview's value row is taller than a detail cell's. */
  tall?: boolean;
}) {
  return (
    <>
      <dt className={LABEL}>{label}</dt>
      {state.status === "loading" ? (
        <>
          {/* Same line heights as a loaded cell, so values arrive without moving the page */}
          <dd aria-hidden className={cn("flex items-center", tall ? "h-9" : "h-6")}>
            <span className="h-4 w-20 rounded-sm bg-surface-sunken" />
          </dd>
          <dd aria-hidden className="flex h-4 items-center">
            <span className="h-2.5 w-14 rounded-sm bg-surface-sunken/70" />
          </dd>
        </>
      ) : (
        <dd className={cn("flex items-center truncate text-xs text-ink-muted", tall ? "h-9" : "h-6")}>
          {state.status === "error" && retry ? (
            <button type="button" onClick={state.retry} className="font-medium text-accent hover:underline">
              Couldn&apos;t load · Retry
            </button>
          ) : (
            "Not available"
          )}
        </dd>
      )}
    </>
  );
}

/**
 * A value on the wide overview. Every column opens with a row of the same height so the figures share a
 * baseline, then the detail lines sit beneath in the same small type.
 */
function WideValue({ cell, daylight }: { cell: SummaryCell; daylight: boolean }) {
  const detail = (
    <>
      {cell.detail && (
        <dd title={cell.title} className={DETAIL}>
          {cell.detail}
        </dd>
      )}
      {cell.note && (
        <dd title={cell.title} className="line-clamp-2 text-xs leading-4 tabular-nums text-ink-muted">
          {cell.note}
        </dd>
      )}
    </>
  );

  if (cell.id === "tide-now") {
    const Trend = cell.trend === "rising" ? ArrowUpRight : ArrowDownRight;
    return (
      <>
        <dd className="flex h-9 items-center text-[28px] font-bold leading-9 tabular-nums text-tide">
          <Figure value={cell.value} />
        </dd>
        {cell.detail && (
          <dd className={cn(DETAIL, "flex items-center gap-1")}>
            {cell.trend && <Trend aria-hidden className="size-3.5 shrink-0" strokeWidth={2} />}
            {cell.detail}
          </dd>
        )}
      </>
    );
  }

  if (cell.rating) {
    return (
      <>
        <dd className="flex h-9 flex-wrap content-center items-center gap-x-2.5 gap-y-0.5">
          <FishActivityRating level={cell.rating.level} missing={cell.rating.missing} variant="standard" showLabel={false} />
          <span title={cell.title} className="text-base font-semibold leading-6 text-ink">
            {cell.value}
          </span>
        </dd>
        {detail}
      </>
    );
  }

  const lead: ReactNode = cell.condition ? (
    <WeatherIcon condition={cell.condition} daylight={daylight} className="size-5 shrink-0 text-ink-secondary" />
  ) : null;
  return (
    <>
      <dd title={cell.title} className={cn(VALUE, "flex min-h-9 items-center gap-1.5 !whitespace-normal leading-5")}>
        {lead}
        <span>{cell.value}</span>
      </dd>
      {detail}
    </>
  );
}

interface Slot {
  key: string;
  /** Shown while the cell is not there. */
  label: string;
  cell: SummaryCell | undefined;
  state: DatasetState<unknown>;
  retry?: boolean;
  /** Which layout shows it: the phone and tablet's, or the wide screen's. Both when unset. */
  only?: "narrow" | "wide";
}

function useSlots(timeZone: string) {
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
  const activityState: DatasetState<unknown> = ctx && activityBlocker ? activityBlocker : loading;
  const tideState: DatasetState<unknown> = ctx ? tidesState : loading;
  const weatherStateNow: DatasetState<unknown> = ctx ? weatherState : loading;

  const tideCells = ctx && tides ? tideOverviewCells(tides, ctx) : null;
  const weatherPair = ctx && weather ? weatherCells(weather, ctx) : null; // [wind, weather]

  const primary: Slot[] = [
    { key: "tide", label: "Predicted tide now", cell: tideCells?.[0], state: tideState, retry: true },
    {
      key: "outlook",
      label: ctx?.isToday === false ? "Fishing outlook" : "Today's fishing outlook",
      cell: ctx && activity ? outlookCell(activity, ctx) : undefined,
      state: activityState,
      retry: true,
    },
  ];
  // The wide screen adds the next favorable window and the current weather and wind to the same band
  const wide: Slot[] = [
    ...primary,
    {
      key: "next-window",
      label: ctx?.isToday === false ? "Best fishing windows" : "Next favorable window",
      cell: ctx && activity ? nextWindowCell(activity, ctx) : undefined,
      state: activityState,
    },
    {
      key: "conditions",
      label: ctx?.isToday === false ? "Weather and wind" : "Conditions now",
      cell: ctx && weather ? conditionsNowCell(weather, ctx) : undefined,
      state: weatherStateNow,
      retry: true,
    },
  ];
  const details: Slot[] = [
    {
      key: "best",
      label: "Best fishing windows",
      cell: ctx && activity ? bestTimesCell(activity, ctx) : undefined,
      state: activityState,
      only: "narrow",
    },
    { key: "second", label: "Next high", cell: tideCells?.[1], state: tideState },
    { key: "third", label: "Next low", cell: tideCells?.[2], state: tideState },
    { key: "wind", label: "Peak wind", cell: weatherPair?.[0], state: weatherStateNow },
    { key: "weather", label: "Weather now", cell: weatherPair?.[1], state: weatherStateNow, retry: true, only: "narrow" },
  ];
  // Beside the peak wind on the wide screen, when the current weather has moved up into the band
  const dayRange = ctx && weather ? dayRangeCell(weather, ctx) : null;
  if (dayRange) {
    details.push({ key: "dayRange", label: "Today's high and low", cell: dayRange, state: weatherStateNow, only: "wide" });
  }
  return { primary, wide, details, daylight };
}

/**
 * The two figures that open the page: the tide now and the day's fishing outlook, on one quiet band.
 * Everything else about the day sits under the chart, where it can be read against it.
 */
export function PrimaryOverview({ timeZone }: { timeZone: string }) {
  const { primary, wide, daylight } = useSlots(timeZone);

  return (
    <>
      <dl
        aria-label="Tide and fishing outlook"
        className="mt-3 grid grid-cols-2 gap-x-4 rounded-md bg-surface-sunken/70 px-3.5 py-2.5 md:px-5 md:py-3 lg:hidden"
      >
        {primary.map(({ key, label, cell, state, retry }) => (
          <div key={key} className="min-w-0">
            {cell ? (
              <>
                <dt className={LABEL}>{cell.label}</dt>
                <PrimaryValue cell={cell} />
              </>
            ) : (
              <Pending label={label} state={state} retry={!!retry} />
            )}
          </div>
        ))}
      </dl>

      {/* Wide screens spread four figures across one band: tide, outlook, next window, conditions */}
      <dl
        aria-label="Tide, fishing outlook, next favorable window and current conditions"
        className="mt-4 hidden grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)_minmax(0,1.25fr)_minmax(0,1.25fr)] gap-x-8 rounded-md bg-surface-sunken/70 px-5 py-3 lg:grid"
      >
        {wide.map(({ key, label, cell, state, retry }) => (
          <div key={key} className="min-w-0">
            {cell ? (
              <>
                <dt className={LABEL}>{cell.label}</dt>
                <WideValue cell={cell} daylight={daylight} />
              </>
            ) : (
              <Pending label={label} state={state} retry={!!retry} tall />
            )}
          </div>
        ))}
      </dl>
    </>
  );
}

/**
 * Under the chart: the best fishing windows, then the next high and low tide, then the wind and weather.
 * Rows are separated by full-width rules and the columns have none; on a wide screen it is one row.
 */
export function DayConditions({ timeZone }: { timeZone: string }) {
  const { details, daylight } = useSlots(timeZone);

  return (
    <dl
      aria-label="Conditions summary"
      className="mt-3 grid grid-cols-2 md:grid-cols-4 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)_minmax(0,1.25fr)_minmax(0,1.25fr)] lg:gap-x-8 lg:px-5"
    >
      {details.map(({ key, label, cell, state, retry, only }, i) => (
        <div
          key={key}
          className={cn(
            "min-w-0 border-t border-rule py-2.5 pr-4 lg:py-3 lg:pr-0",
            i === 0 && "col-span-2 md:col-span-4 lg:col-span-1",
            only === "narrow" && "lg:hidden",
            only === "wide" && "max-lg:hidden",
          )}
        >
          {cell ? (
            <>
              <dt className={LABEL}>{cell.label}</dt>
              <DetailValue cell={cell} daylight={daylight} />
            </>
          ) : (
            <Pending label={label} state={state} retry={!!retry} />
          )}
        </div>
      ))}
    </dl>
  );
}

"use client";

import { ArrowDownRight, ArrowUpRight, Wind } from "lucide-react";
import type { ReactNode } from "react";

import { FishActivityRating } from "@/components/activity/FishActivityRating";
import { WeatherIcon } from "@/components/forecast/WeatherIcon";
import { useActivityModel } from "@/lib/activity/useActivityModel";
import { isDaylight, astronomyFor } from "@/lib/forecast/day";
import { useReportDate } from "@/lib/forecast/report-date";
import {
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

/** Labels shown while a cell loads, in the order the cells sit: tide, outlook, next high, next low, weather, wind. */
const PLACEHOLDER_LABELS = ["Predicted tide now", "Today's outlook", "Next high", "Next low", "Weather now", "Peak wind"];
/** The cell that carries the retry button for each dataset, so a failure shows it once. */
const RETRY_AT = { tides: 0, activity: 1, weather: 4 } as const;

const LABEL = "truncate text-[11px] font-medium uppercase tracking-[0.06em] text-ink-muted";
const DETAIL = "mt-0.5 line-clamp-2 text-[13px] tabular-nums text-ink-secondary";

/** Rules sit between rows on a phone and tablet; the wide layout is one open row. */
const SLOT = cn(
  "min-w-0 py-3.5 xl:py-1",
  "max-xl:border-t max-xl:border-rule",
  "max-md:nth-[-n+2]:border-t-0 md:max-xl:nth-[-n+3]:border-t-0",
);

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

function CellValue({ cell, daylight }: { cell: SummaryCell; daylight: boolean }) {
  if (cell.id === "tide-now") {
    const Trend = cell.trend === "rising" ? ArrowUpRight : ArrowDownRight;
    return (
      <>
        <dd className="mt-1 text-[34px] font-bold leading-[1.15] tabular-nums text-tide">
          <Figure value={cell.value} />
        </dd>
        {cell.detail && (
          <dd className={cn(DETAIL, "flex items-center gap-1")}>
            {cell.trend && <Trend aria-hidden className="size-4 shrink-0" strokeWidth={2} />}
            {cell.detail}
          </dd>
        )}
      </>
    );
  }

  if (cell.rating) {
    return (
      <>
        <dd className="mt-2 flex h-[22px] items-center">
          <FishActivityRating level={cell.rating.level} missing={cell.rating.missing} variant="standard" showLabel={false} />
        </dd>
        <dd title={cell.title} className="mt-1 truncate text-xl font-bold leading-7 text-ink">
          {cell.value}
        </dd>
        {cell.detail && (
          <dd title={cell.title} className={DETAIL}>
            {cell.detail}
          </dd>
        )}
        {cell.note && <dd className="mt-0.5 truncate text-[13px] tabular-nums text-ink-muted">{cell.note}</dd>}
      </>
    );
  }

  const lead: ReactNode =
    cell.id === "wind" ? (
      <Wind aria-hidden className="size-5 shrink-0 text-accent" strokeWidth={1.75} />
    ) : cell.condition ? (
      <WeatherIcon condition={cell.condition} daylight={daylight} className="size-6 shrink-0 text-ink-secondary" />
    ) : null;

  return (
    <>
      <dd
        title={cell.title}
        className={cn(
          "mt-1 flex items-center gap-2 truncate font-bold tabular-nums text-ink",
          cell.compact ? "text-[17px] leading-8" : "text-xl leading-8",
        )}
      >
        {lead}
        <span className="truncate">{cell.value}</span>
      </dd>
      {cell.detail && (
        <dd title={cell.title} className={DETAIL}>
          {cell.detail}
        </dd>
      )}
    </>
  );
}

function Pending({ label, state, retry }: { label: string; state: DatasetState<unknown>; retry: boolean }) {
  return (
    <div className={SLOT}>
      <dt className={LABEL}>{label}</dt>
      {state.status === "loading" ? (
        <>
          {/* Same line heights as a loaded cell, so values arrive without moving the page */}
          <dd aria-hidden className="mt-1 flex h-8 items-center">
            <span className="h-5 w-24 rounded-sm bg-surface-sunken" />
          </dd>
          <dd aria-hidden className="mt-0.5 flex h-[19.5px] items-center">
            <span className="h-3 w-16 rounded-sm bg-surface-sunken/70" />
          </dd>
        </>
      ) : (
        <dd className="mt-1 flex h-8 items-center truncate text-[13px] text-ink-muted">
          {state.status === "error" && retry ? (
            <button type="button" onClick={state.retry} className="font-medium text-accent hover:underline">
              Couldn&apos;t load · Retry
            </button>
          ) : (
            "Not available"
          )}
        </dd>
      )}
    </div>
  );
}

/**
 * The overview's opening figures, set directly on the page with no boxes: the tide now, the day's
 * fishing outlook as a fish count, the next high and low, then weather and wind. Two columns on a
 * phone, three on a tablet, one open row on wide screens.
 */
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

  const tideCells = ctx && tides ? tideOverviewCells(tides, ctx) : null;
  const weatherPair = ctx && weather ? weatherCells(weather, ctx) : null; // [wind, weather]
  const cells: (SummaryCell | undefined)[] = [
    tideCells?.[0],
    ctx && activity ? outlookCell(activity, ctx) : undefined,
    tideCells?.[1],
    tideCells?.[2],
    weatherPair?.[1],
    weatherPair?.[0],
  ];
  const states: DatasetState<unknown>[] = [
    ctx ? tidesState : loading,
    ctx && activityBlocker ? activityBlocker : loading,
    ctx ? tidesState : loading,
    ctx ? tidesState : loading,
    ctx ? weatherState : loading,
    ctx ? weatherState : loading,
  ];

  return (
    <dl
      aria-label="Conditions summary"
      className="mt-6 grid grid-cols-2 gap-x-8 border-b border-rule md:grid-cols-3 xl:grid-cols-6 xl:pb-5"
    >
      {cells.map((cell, i) =>
        cell ? (
          <div key={cell.id} className={SLOT}>
            <dt className={LABEL}>{cell.label}</dt>
            <CellValue cell={cell} daylight={daylight} />
          </div>
        ) : (
          <Pending
            key={PLACEHOLDER_LABELS[i]}
            label={PLACEHOLDER_LABELS[i]}
            state={states[i]}
            retry={i === RETRY_AT.tides || i === RETRY_AT.activity || i === RETRY_AT.weather}
          />
        ),
      )}
    </dl>
  );
}

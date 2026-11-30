"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { Fragment } from "react";

import { DataSourceLine } from "@/components/status/DataSourceLine";
import { SectionMessage } from "@/components/status/SectionMessage";
import { useReportDate } from "@/lib/forecast/report-date";
import { tideDays } from "@/lib/forecast/tables";
import { addDays, formatDuration, formatLocalDateLabel, formatTime } from "@/lib/format/time";
import { formatHeight, formatHeightValue } from "@/lib/format/units";
import { usableData } from "@/lib/hooks/dataset-state";
import { useTides } from "@/lib/hooks/forecast";
import { usePreferences } from "@/lib/prefs/PreferencesProvider";
import { cn } from "@/lib/utils";

import { ReportSection, ScrollRegion, TABLE } from "./ReportSection";

const DAYS_SHOWN = 3;

function signedHeight(m: number, unit: "ft" | "m") {
  const text = formatHeightValue(m, unit);
  return m > 0 && text !== "0.0" ? `+${text}` : text;
}

export function TideEventTable() {
  const { date, timeZone, week } = useReportDate();
  const { preferences } = usePreferences();
  const state = useTides();
  const tides = usableData(state);
  const { heightUnit: unit, timeFormat } = preferences;

  const lastDay = week[week.length - 1];
  const dates =
    date && lastDay ? Array.from({ length: DAYS_SHOWN }, (_, i) => addDays(date, i)).filter((d) => d <= lastDay) : [];
  const days = tides ? tideDays(tides, dates, timeZone) : [];

  return (
    <ReportSection
      id="tides"
      title="Tides"
      aside={<span className="text-xs text-ink-muted">Predicted heights above mean lower low water (MLLW)</span>}
      footer={
        <div className="space-y-1">
          <p className="text-xs leading-relaxed text-ink-muted">
            Tide predictions describe water level only. Slack current does not necessarily occur at high or low water;
            see Water conditions for current predictions where available.
          </p>
          <DataSourceLine items={[{ label: "Tides", state, extra: "datum MLLW" }]} />
        </div>
      }
    >
      {!tides ? (
        <div className="flex h-[300px] items-center justify-center rounded-sm bg-surface-sunken/60">
          <SectionMessage state={state} loadingText="Loading tide predictions…" />
        </div>
      ) : (
        <ScrollRegion label="Tide times">
          <table className={TABLE.table}>
            <thead>
              <tr>
                <th scope="col" className={cn(TABLE.th, "w-[160px]")}>
                  Day
                </th>
                <th scope="col" className={TABLE.th}>
                  Tide
                </th>
                <th scope="col" className={TABLE.th}>
                  Time
                </th>
                <th scope="col" className={cn(TABLE.th, "text-right")}>
                  Height
                </th>
                <th scope="col" className={TABLE.th}>
                  <span className="pl-4">Preceding interval</span>
                </th>
                <th scope="col" className={cn(TABLE.th, "text-right")}>
                  Tidal range
                </th>
              </tr>
            </thead>
            <tbody>
              {days.map((day) => (
                <Fragment key={day.date}>
                  {day.rows.map((row, i) => {
                    const high = row.event.type === "high";
                    const Arrow = high ? ArrowUp : ArrowDown;
                    return (
                      <tr key={row.event.time} className={i === day.rows.length - 1 ? "[&>td]:border-rule-strong" : ""}>
                        {i === 0 && (
                          <th
                            scope="rowgroup"
                            rowSpan={day.rows.length}
                            className={cn(TABLE.td, "border-rule-strong text-left font-medium")}
                          >
                            {formatLocalDateLabel(day.date, "short")}
                          </th>
                        )}
                        <td className={TABLE.td}>
                          <span className="inline-flex items-center gap-1.5">
                            <Arrow aria-hidden className="size-3.5 text-tide" strokeWidth={2} />
                            {high ? "High" : "Low"}
                          </span>
                        </td>
                        <td className={cn(TABLE.td, "font-medium")}>
                          {formatTime(row.event.time, timeZone, timeFormat)}
                        </td>
                        <td className={cn(TABLE.td, "text-right")}>{formatHeight(row.event.heightM, unit)}</td>
                        <td className={cn(TABLE.td, "text-ink-secondary")}>
                          <span className="pl-4">
                            {row.intervalMinutes === null || row.changeM === null
                              ? "—"
                              : `${high ? "Rising" : "Falling"} ${formatDuration(row.intervalMinutes)}, ${signedHeight(row.changeM, unit)} ${unit}`}
                          </span>
                        </td>
                        {i === 0 && (
                          <td
                            rowSpan={day.rows.length}
                            className={cn(TABLE.td, "border-rule-strong text-right text-ink-secondary")}
                          >
                            {day.rangeM === null ? "—" : formatHeight(day.rangeM, unit)}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </Fragment>
              ))}
            </tbody>
          </table>
        </ScrollRegion>
      )}
    </ReportSection>
  );
}

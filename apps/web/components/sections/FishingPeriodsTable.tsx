"use client";

import { DataSourceLine } from "@/components/status/DataSourceLine";
import { SectionMessage } from "@/components/status/SectionMessage";
import { tidalWindows } from "@/lib/forecast/day";
import { useReportDate } from "@/lib/forecast/report-date";
import { periodRows } from "@/lib/forecast/tables";
import { SOLUNAR_EVENT_LABELS } from "@/lib/format/labels";
import { formatDuration, formatTime, formatTimeRange } from "@/lib/format/time";
import { usableData } from "@/lib/hooks/dataset-state";
import { useAstronomy, useTides } from "@/lib/hooks/forecast";
import { usePreferences } from "@/lib/prefs/PreferencesProvider";
import { cn } from "@/lib/utils";

import { ReportSection, ScrollRegion, TABLE } from "./ReportSection";

export function FishingPeriodsTable() {
  const { range, timeZone } = useReportDate();
  const { preferences } = usePreferences();
  const astronomyState = useAstronomy();
  const tidesState = useTides();
  const astronomy = usableData(astronomyState);
  const tides = usableData(tidesState);
  const { timeFormat, tidalWindowHours: hours } = preferences;

  const windows = tides ? tidalWindows(tides.events, hours) : [];
  const rows = astronomy && range ? periodRows(astronomy.solunar, range, windows) : [];

  return (
    <ReportSection
      id="fishing-times"
      title="Fishing times"
      aside={<span className="text-xs text-ink-muted">Overlap uses your ±{hours} h tidal windows</span>}
      footer={
        <div className="space-y-1">
          <p className="max-w-[72ch] text-xs leading-relaxed text-ink-muted">
            Solunar periods are traditional planning indicators based on the moon&apos;s position. Major periods span
            about two hours around the moon passing overhead or underfoot; minor periods span about an hour around
            moonrise and moonset. They are astronomical calculations and one of three inputs to the fishing activity
            rating; tests of them as predictors of catch are mostly negative or mixed.
          </p>
          <DataSourceLine items={[{ label: "Fishing periods", state: astronomyState }]} />
        </div>
      }
    >
      {!astronomy ? (
        <div className="flex h-[180px] items-center justify-center rounded-sm bg-surface-sunken/60">
          <SectionMessage state={astronomyState} loadingText="Loading fishing periods…" />
        </div>
      ) : (
        <ScrollRegion label="Fishing periods">
          <table className={TABLE.table}>
            <thead>
              <tr>
                <th scope="col" className={cn(TABLE.th, "w-[120px]")}>
                  Period
                </th>
                <th scope="col" className={TABLE.th}>
                  Time
                </th>
                <th scope="col" className={TABLE.th}>
                  Duration
                </th>
                <th scope="col" className={TABLE.th}>
                  Astronomical event
                </th>
                <th scope="col" className={TABLE.th}>
                  Overlap with tidal windows
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ period, durationMinutes, overlaps }) => {
                const major = period.type === "major";
                return (
                  <tr key={period.start}>
                    <th scope="row" className={cn(TABLE.td, "text-left font-medium")}>
                      <span className="inline-flex items-center gap-2">
                        <span
                          aria-hidden
                          className={cn(
                            "inline-block w-3 rounded-[1px]",
                            major ? "h-3 bg-solunar-major" : "h-2 bg-solunar-minor",
                          )}
                        />
                        {major ? "Major" : "Minor"}
                      </span>
                    </th>
                    <td className={cn(TABLE.td, "font-medium")}>
                      {formatTimeRange(period.start, period.end, timeZone, timeFormat)}
                    </td>
                    <td className={cn(TABLE.td, "text-ink-secondary")}>{formatDuration(durationMinutes)}</td>
                    <td className={cn(TABLE.td, "text-ink-secondary")}>
                      {SOLUNAR_EVENT_LABELS[period.event]} {formatTime(period.eventTime, timeZone, timeFormat)}
                    </td>
                    <td className={TABLE.td}>
                      {!tides ? (
                        <span className="text-ink-muted">Tide data unavailable</span>
                      ) : overlaps.length === 0 ? (
                        <span className="text-ink-muted">None</span>
                      ) : (
                        overlaps.map((o) => (
                          <span key={o.eventTime} className="mr-3 inline-block">
                            {formatDuration(o.minutes)} with {o.type === "high" ? "high" : "low"} tide{" "}
                            {formatTime(o.eventTime, timeZone, timeFormat)}
                          </span>
                        ))
                      )}
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={5} className={cn(TABLE.td, "text-ink-muted")}>
                    No solunar periods fall on this day.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </ScrollRegion>
      )}
    </ReportSection>
  );
}

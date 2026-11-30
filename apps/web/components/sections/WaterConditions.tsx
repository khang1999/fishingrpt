"use client";

import { ArrowUp } from "lucide-react";
import type { ReactNode } from "react";

import { describeSource } from "@/lib/forecast/sources";
import { SectionMessage } from "@/components/status/SectionMessage";
import { useReportDate } from "@/lib/forecast/report-date";
import { currentEventsInRange, temperatureTrend } from "@/lib/forecast/tables";
import { compassPoint } from "@/lib/format/direction";
import { formatAge, formatTime, type TimeFormat } from "@/lib/format/time";
import { convertTemperature, formatCurrentSpeed, formatHeight, formatTemperature } from "@/lib/format/units";
import { useWater } from "@/lib/hooks/forecast";
import { usePreferences } from "@/lib/prefs/PreferencesProvider";
import type { CurrentEventType, DataSource, MeasurementKind } from "@/lib/types";
import { cn } from "@/lib/utils";

import { ReportSection, ScrollRegion } from "./ReportSection";

const KIND_LABELS: Record<MeasurementKind, string> = {
  observed: "Observed",
  forecast: "Forecast",
  predicted: "Predicted",
  calculated: "Calculated",
};

const CURRENT_LABELS: Record<CurrentEventType, string> = {
  slack: "Slack",
  "max-flood": "Max flood",
  "max-ebb": "Max ebb",
};

function KindTag({ kind }: { kind: MeasurementKind }) {
  return (
    <span
      className={cn(
        "rounded-sm border px-1 py-px text-[11px] leading-none",
        kind === "observed" ? "border-ink-muted text-ink-secondary" : "border-dashed border-ink-muted text-ink-muted",
      )}
    >
      {KIND_LABELS[kind]}
    </span>
  );
}

function SourceNote({
  source,
  time,
  now,
  timeZone,
  timeFormat,
}: {
  source: DataSource;
  time?: string;
  now: number | null;
  timeZone: string;
  timeFormat: TimeFormat;
}) {
  const nearby = source.isNearbyStation ? "Nearby station, not at this spot" : null;
  return (
    <div className="mt-0.5 text-xs leading-relaxed text-ink-muted">
      {describeSource(source)}
      {time && now !== null && ` · ${formatTime(time, timeZone, timeFormat)} (${formatAge(Date.parse(time), now)})`}
      {nearby && <span className="block text-ink-secondary">{nearby}</span>}
    </div>
  );
}

function Row({ label, kind, children }: { label: string; kind?: MeasurementKind; children: ReactNode }) {
  return (
    <div className="grid gap-1.5 border-b border-rule py-2.5 sm:grid-cols-[200px_1fr] sm:gap-4">
      <dt className="flex items-start gap-2 text-[13px] font-medium text-ink-secondary">
        {label}
        {kind && <KindTag kind={kind} />}
      </dt>
      <dd className="min-w-0 text-[13px] tabular-nums text-ink">{children}</dd>
    </div>
  );
}

function NotReported({ what }: { what: string }) {
  return <span className="text-ink-muted">No {what} reported for this location.</span>;
}

export function WaterConditions() {
  const { range, now, timeZone } = useReportDate();
  const { preferences } = usePreferences();
  const state = useWater();
  const { temperatureUnit: tu, heightUnit, windUnit, timeFormat } = preferences;

  const water = state.status === "available" || state.status === "stale" ? state.data : null;

  return (
    <ReportSection
      id="water-conditions"
      title="Water conditions"
      aside={<span className="text-xs text-ink-muted">Shown only where a station reports it</span>}
    >
      {!water ? (
        <div
          className={cn(
            "flex items-center rounded-sm",
            state.status === "loading" ? "h-[200px] justify-center bg-surface-sunken/60" : "border-y border-rule py-3",
          )}
        >
          <SectionMessage state={state} loadingText="Loading water conditions…" />
        </div>
      ) : (
        <dl className="border-t border-rule-strong">
          <Row label="Water temperature" kind={water.temperature?.latest.source.kind}>
            {water.temperature ? (
              (() => {
                const t = water.temperature;
                const trend = temperatureTrend(t.recent);
                const change = trend
                  ? Math.abs(convertTemperature(trend.changeC, tu) - convertTemperature(0, tu)).toFixed(1)
                  : null;
                return (
                  <>
                    <span className="text-[15px] font-semibold">{formatTemperature(t.latest.value, tu)}</span>
                    {trend && (
                      <span className="ml-3 text-ink-secondary">
                        {trend.direction === "steady"
                          ? `Steady over ${trend.hours} h`
                          : `${trend.direction === "rising" ? "Up" : "Down"} ${change}°${tu} over ${trend.hours} h`}
                      </span>
                    )}
                    <SourceNote
                      source={t.latest.source}
                      time={t.latest.time}
                      now={now}
                      timeZone={timeZone}
                      timeFormat={timeFormat}
                    />
                  </>
                );
              })()
            ) : (
              <NotReported what="water temperature" />
            )}
          </Row>

          <Row label="Tidal current" kind={water.currents?.source.kind}>
            {water.currents && range ? (
              <>
                <ScrollRegion label="Tidal current predictions">
                  <table className="w-full max-w-[520px] whitespace-nowrap border-collapse text-[13px] tabular-nums">
                    <thead>
                      <tr className="text-left text-xs text-ink-muted">
                        <th className="pb-1 pr-4 font-normal">Time</th>
                        <th className="pb-1 pr-4 font-normal">Event</th>
                        <th className="pb-1 pr-4 font-normal">Speed</th>
                        <th className="pb-1 font-normal">Flowing toward</th>
                      </tr>
                    </thead>
                    <tbody>
                      {currentEventsInRange(water.currents.events, range).map((e) => (
                        <tr key={e.time} className="border-t border-rule">
                          <td className="py-1 pr-4 font-medium">{formatTime(e.time, timeZone, timeFormat)}</td>
                          <td className="py-1 pr-4">{CURRENT_LABELS[e.type]}</td>
                          <td className="py-1 pr-4">
                            {e.type === "slack" ? "—" : formatCurrentSpeed(e.speedMs, windUnit)}
                          </td>
                          <td className="py-1">
                            {e.directionToDeg === null ? (
                              "—"
                            ) : (
                              <span className="inline-flex items-center gap-1">
                                <ArrowUp
                                  aria-hidden
                                  className="size-3.5 text-tide"
                                  strokeWidth={2.25}
                                  style={{ transform: `rotate(${e.directionToDeg}deg)` }}
                                />
                                {compassPoint(e.directionToDeg)} ({e.directionToDeg}°)
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </ScrollRegion>
                <SourceNote source={water.currents.source} now={now} timeZone={timeZone} timeFormat={timeFormat} />
              </>
            ) : (
              <NotReported what="tidal current predictions" />
            )}
          </Row>

          <Row label="Waves" kind={water.waves?.source.kind}>
            {water.waves ? (
              <>
                <span className="text-[15px] font-semibold">{formatHeight(water.waves.value.heightM, heightUnit)}</span>
                <span className="ml-3 text-ink-secondary">
                  {water.waves.value.periodS} s period
                  {water.waves.value.fromDeg !== null && ` · from ${compassPoint(water.waves.value.fromDeg)}`}
                </span>
                <SourceNote
                  source={water.waves.source}
                  time={water.waves.time}
                  now={now}
                  timeZone={timeZone}
                  timeFormat={timeFormat}
                />
              </>
            ) : (
              <NotReported what="wave data" />
            )}
          </Row>

          <Row label="Salinity" kind={water.salinityPsu?.source.kind}>
            {water.salinityPsu ? (
              <>
                <span className="text-[15px] font-semibold">{water.salinityPsu.value.toFixed(1)} PSU</span>
                <SourceNote
                  source={water.salinityPsu.source}
                  time={water.salinityPsu.time}
                  now={now}
                  timeZone={timeZone}
                  timeFormat={timeFormat}
                />
              </>
            ) : (
              <NotReported what="salinity" />
            )}
          </Row>
        </dl>
      )}
    </ReportSection>
  );
}

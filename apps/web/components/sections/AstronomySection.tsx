"use client";

import { DataSourceLine } from "@/components/status/DataSourceLine";
import { SectionMessage } from "@/components/status/SectionMessage";
import { astronomyFor } from "@/lib/forecast/day";
import { useReportDate } from "@/lib/forecast/report-date";
import { MOON_PHASE_LABELS } from "@/lib/format/labels";
import { formatDuration, formatHourTick, formatTime, minutesBetween } from "@/lib/format/time";
import { formatPercent } from "@/lib/format/units";
import { usableData } from "@/lib/hooks/dataset-state";
import { useAstronomy } from "@/lib/hooks/forecast";
import { usePreferences } from "@/lib/prefs/PreferencesProvider";
import type { DailyAstronomy, Instant } from "@/lib/types";

import { MoonPhase } from "./MoonPhase";
import { ReportSection, SubHeading } from "./ReportSection";

function Item({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 border-b border-rule py-1.5 text-[13px] tabular-nums">
      <dt className="text-ink-secondary">{label}</dt>
      <dd className="font-medium text-ink">{value}</dd>
    </div>
  );
}

/** Night, twilight and daylight across the local day. */
function DaylightTimeline({
  day,
  range,
  now,
  timeZone,
  timeFormat,
}: {
  day: DailyAstronomy;
  range: { start: number; end: number };
  now: number | null;
  timeZone: string;
  timeFormat: "12h" | "24h";
}) {
  const pct = (iso: Instant | null, fallback: number) =>
    iso === null ? fallback : ((Date.parse(iso) - range.start) / (range.end - range.start)) * 100;
  const firstLight = pct(day.firstLight, pct(day.sunrise, 50));
  const sunrise = pct(day.sunrise, 50);
  const sunset = pct(day.sunset, 50);
  const lastLight = pct(day.lastLight, pct(day.sunset, 50));
  const nowPct = now !== null && now >= range.start && now < range.end ? pct(new Date(now).toISOString(), 0) : null;
  const ticks = [6, 12, 18].map((h) => range.start + h * 3_600_000);
  return (
    <div>
      <div className="relative h-3 overflow-hidden rounded-sm bg-ink/15" aria-hidden>
        <div
          className="absolute inset-y-0 bg-solunar-minor/45"
          style={{ left: `${firstLight}%`, width: `${lastLight - firstLight}%` }}
        />
        <div
          className="absolute inset-y-0 bg-solunar-minor"
          style={{ left: `${sunrise}%`, width: `${sunset - sunrise}%` }}
        />
        {nowPct !== null && <div className="absolute inset-y-0 w-px bg-ink" style={{ left: `${nowPct}%` }} />}
      </div>
      <div className="relative mt-1 h-4 text-[11px] text-ink-muted" aria-hidden>
        {ticks.map((t) => (
          <span
            key={t}
            className="absolute -translate-x-1/2"
            style={{ left: `${((t - range.start) / (range.end - range.start)) * 100}%` }}
          >
            {formatHourTick(t, timeZone, timeFormat)}
          </span>
        ))}
      </div>
      <p className="sr-only">
        Daylight from {day.sunrise ? formatTime(day.sunrise, timeZone, timeFormat) : "unknown"} to{" "}
        {day.sunset ? formatTime(day.sunset, timeZone, timeFormat) : "unknown"}.
      </p>
      <div className="mt-1 flex gap-4 text-xs text-ink-secondary">
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="inline-block size-2.5 rounded-[1px] bg-solunar-minor" />
          Daylight
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="inline-block size-2.5 rounded-[1px] bg-solunar-minor/45" />
          Civil twilight
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="inline-block size-2.5 rounded-[1px] bg-ink/15" />
          Night
        </span>
      </div>
    </div>
  );
}

export function AstronomySection() {
  const { date, range, now, isToday, timeZone } = useReportDate();
  const { preferences } = usePreferences();
  const state = useAstronomy();
  const astronomy = usableData(state);
  const { timeFormat } = preferences;
  const day = astronomy && date ? astronomyFor(astronomy.days, date) : null;
  const t = (iso: Instant | null) => (iso ? formatTime(iso, timeZone, timeFormat) : "None this day");

  return (
    <ReportSection
      id="astronomy"
      title="Sun and moon"
      footer={<DataSourceLine items={[{ label: "Sun and moon", state }]} />}
    >
      {!day || !range ? (
        <div className="flex h-[200px] items-center justify-center rounded-sm bg-surface-sunken/60">
          <SectionMessage state={state} loadingText="Loading sun and moon times…" />
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-x-10 gap-y-4 md:grid-cols-3">
            <div>
              <SubHeading>Sun</SubHeading>
              <dl className="mt-1">
                <Item label="First light" value={t(day.firstLight)} />
                <Item label="Sunrise" value={t(day.sunrise)} />
                <Item label="Sunset" value={t(day.sunset)} />
                <Item label="Last light" value={t(day.lastLight)} />
                {day.sunrise && day.sunset && (
                  <Item label="Daylight" value={formatDuration(minutesBetween(day.sunrise, day.sunset))} />
                )}
              </dl>
            </div>
            <div>
              <SubHeading>Moon</SubHeading>
              <dl className="mt-1">
                <Item label="Moonrise" value={t(day.moonrise)} />
                <Item label="Moonset" value={t(day.moonset)} />
                <Item label="Overhead (transit)" value={t(day.moonTransit)} />
                <Item label="Underfoot (opposite transit)" value={t(day.moonOppositeTransit)} />
              </dl>
            </div>
            <div>
              <SubHeading>Phase</SubHeading>
              <div className="mt-2 flex items-center gap-3">
                <MoonPhase angle={day.moonPhaseAngle} />
                <div className="text-[13px]">
                  <div className="font-medium text-ink">{MOON_PHASE_LABELS[day.moonPhase]}</div>
                  <div className="tabular-nums text-ink-secondary">
                    {formatPercent(day.moonIllumination)} illuminated
                  </div>
                  <div className="text-xs text-ink-muted">At local noon</div>
                </div>
              </div>
            </div>
          </div>
          <DaylightTimeline
            day={day}
            range={range}
            now={isToday ? now : null}
            timeZone={timeZone}
            timeFormat={timeFormat}
          />
        </div>
      )}
    </ReportSection>
  );
}

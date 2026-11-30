import { ScrollRegion, TABLE } from "@/components/sections/ReportSection";
import type { WeekForecast } from "@/lib/forecast/prerender";
import { MOON_PHASE_LABELS } from "@/lib/format/labels";
import { formatLocalDateLabel, formatTime, formatTimeRange, formatTimeZoneName } from "@/lib/format/time";
import { formatHeight, formatPercent } from "@/lib/format/units";
import type { SolunarPeriod, Spot } from "@/lib/types";
import { cn } from "@/lib/utils";

const DASH = <span className="text-ink-muted">—</span>;

/**
 * The week's tides, sun, moon and fishing periods as plain dated rows, rendered when the
 * site is built so the information is in the page HTML. It uses fixed US units and a
 * 12-hour clock because it is prerendered; the interactive report follows preferences.
 */
export function WeekTideTable({ location, week }: { location: Spot; week: WeekForecast }) {
  const tz = location.timezone;
  const time = (iso: string) => formatTime(iso, tz, "12h");
  const periods = (list: SolunarPeriod[]) =>
    list.length
      ? list.map((p) => (
          <span key={p.start} className="block">
            {formatTimeRange(p.start, p.end, tz, "12h")}
          </span>
        ))
      : DASH;
  const first = week.rows[0].date;
  const last = week.rows[week.rows.length - 1].date;
  const range = `${formatLocalDateLabel(first, "short")} – ${formatLocalDateLabel(last, "short")}`;

  return (
    <section aria-labelledby="week-table-heading" className="mt-16 border-t border-rule pt-7">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 id="week-table-heading" className="text-lg font-semibold text-ink">
          {location.name} tide table and fishing times, {range}
        </h2>
        {week.isDemonstration && (
          <span className="text-xs text-ink-secondary">Demonstration data, not real conditions at this location</span>
        )}
      </div>
      <ScrollRegion label="Seven-day tide table" className="mt-4">
        <table className={TABLE.table}>
          <caption className="sr-only">
            High and low tides, sunrise and sunset, moon phase, and major and minor fishing periods for each day.
          </caption>
          <thead>
            <tr>
              {["Date", "Tides", "Sunrise", "Sunset", "Moon", "Major periods", "Minor periods"].map((h) => (
                <th key={h} scope="col" className={TABLE.th}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {week.rows.map((row) => {
              const sun = row.astronomy;
              return (
                <tr key={row.date}>
                  <th scope="row" className={cn(TABLE.td, "align-top text-left font-medium")}>
                    {formatLocalDateLabel(row.date, "short")}
                  </th>
                  <td className={cn(TABLE.td, "align-top")}>
                    {row.tides.length
                      ? row.tides.map((e) => (
                          <span key={e.time} className="grid grid-cols-[4.75rem_2.5rem_3.25rem]">
                            <span>{time(e.time)}</span>
                            <span className="text-ink-secondary">{e.type === "high" ? "High" : "Low"}</span>
                            <span className="text-right">{formatHeight(e.heightM, "ft")}</span>
                          </span>
                        ))
                      : DASH}
                  </td>
                  <td className={cn(TABLE.td, "align-top")}>{sun?.sunrise ? time(sun.sunrise) : DASH}</td>
                  <td className={cn(TABLE.td, "align-top")}>{sun?.sunset ? time(sun.sunset) : DASH}</td>
                  <td className={cn(TABLE.td, "align-top")}>
                    {sun ? (
                      <>
                        {MOON_PHASE_LABELS[sun.moonPhase]}
                        <span className="text-ink-muted"> · {formatPercent(sun.moonIllumination)}</span>
                      </>
                    ) : (
                      DASH
                    )}
                  </td>
                  <td className={cn(TABLE.td, "align-top")}>{periods(row.major)}</td>
                  <td className={cn(TABLE.td, "align-top")}>{periods(row.minor)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </ScrollRegion>
      <p className="mt-3 text-xs text-ink-muted">
        Tide heights in feet above mean lower low water (MLLW). Times in {formatTimeZoneName(tz, week.preparedAt)}.
        Prepared {formatLocalDateLabel(first, "long")}; the report above updates continuously.
      </p>
    </section>
  );
}

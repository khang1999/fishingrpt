"use client";

import Link from "next/link";

import { DataFreshnessIndicator } from "@/components/status/DataFreshnessIndicator";
import { DemonstrationDataIndicator } from "@/components/status/DemonstrationDataIndicator";
import { SPOT_TYPE_LABELS } from "@/lib/catalog";
import { cityPath, countryPath, statePath } from "@/lib/catalog/hierarchy";
import { useReportDate } from "@/lib/forecast/report-date";
import { formatLocalDateLabel, formatTime, formatTimeZoneName } from "@/lib/format/time";
import { usePreferences } from "@/lib/prefs/PreferencesProvider";
import type { Spot } from "@/lib/types";

import { DateNavigator } from "./DateNavigator";
import { FavoriteLocationButton } from "./FavoriteLocationButton";
import { ShareLocationButton } from "./ShareLocationButton";

const PLACE_LINK = "rounded-sm underline decoration-rule underline-offset-2 hover:text-ink hover:decoration-current";

export function LocationHeader({ location }: { location: Spot }) {
  const { now, today } = useReportDate();
  const { preferences } = usePreferences();
  const tz = location.timezone;

  return (
    <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
      <div className="min-w-0">
        <div className="flex items-center gap-1.5">
          <h1
            id="location-name"
            className="truncate text-[24px] font-semibold leading-tight tracking-tight text-ink md:text-[28px]"
          >
            {location.name}
          </h1>
          <FavoriteLocationButton spotId={location.id} name={location.name} />
          <ShareLocationButton name={location.name} />
        </div>
        <p className="mt-1 text-[13px] text-ink-secondary">
          {SPOT_TYPE_LABELS[location.type]} ·{" "}
          <Link href={cityPath(location)} className={PLACE_LINK}>
            {location.cityName}
          </Link>
          ,{" "}
          <Link href={statePath(location)} className={PLACE_LINK}>
            {location.stateName}
          </Link>
          ,{" "}
          <Link href={countryPath(location.countrySlug)} className={PLACE_LINK}>
            {location.countryName}
          </Link>
          {now !== null && today && (
            <span className="tabular-nums text-ink-muted">
              {" · "}
              {formatLocalDateLabel(today, "short")}, {formatTime(now, tz, preferences.timeFormat)}{" "}
              {formatTimeZoneName(tz, now)}
            </span>
          )}
        </p>
      </div>

      <div className="flex flex-col items-start gap-2 xl:items-end">
        <div className="flex items-center gap-3">
          <DemonstrationDataIndicator />
          <DataFreshnessIndicator now={now} />
        </div>
        <DateNavigator />
      </div>
    </header>
  );
}

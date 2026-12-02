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
import { cn } from "@/lib/utils";

import { DateNavigator } from "./DateNavigator";
import { FavoriteLocationButton } from "./FavoriteLocationButton";
import { ShareLocationButton } from "./ShareLocationButton";

const PLACE_LINK = "rounded-sm underline decoration-rule underline-offset-2 hover:text-ink hover:decoration-current";

export function LocationHeader({ location }: { location: Spot }) {
  const { now, today } = useReportDate();
  const { preferences } = usePreferences();
  const tz = location.timezone;

  const { cityName, stateName, countryName } = location;
  // A phone has no room to spell out the country the visitor is most likely in
  const hideCountryOnPhone = countryName === "United States";
  const status = (
    <>
      <DemonstrationDataIndicator />
      <DataFreshnessIndicator now={now} />
    </>
  );

  return (
    <header className="md:flex md:flex-wrap md:items-end md:justify-between md:gap-x-8 md:gap-y-3">
      <div className="min-w-0">
        <div className="flex items-center gap-1.5">
          <h1
            id="location-name"
            className="min-w-0 truncate text-[22px] font-semibold leading-tight tracking-tight text-ink md:text-[28px]"
          >
            {location.name}
          </h1>
          <div className="ml-auto flex shrink-0 items-center gap-1.5 md:ml-0">
            <FavoriteLocationButton spotId={location.id} name={location.name} />
            <ShareLocationButton location={location} />
          </div>
        </div>
        <div className="mt-0.5 flex items-center justify-between gap-3 text-xs md:mt-1 md:block md:text-[13px]">
          <p className="min-w-0 truncate text-ink-secondary">
            {SPOT_TYPE_LABELS[location.type]} ·{" "}
            <Link href={cityPath(location)} className={PLACE_LINK}>
              {cityName}
            </Link>
            ,{" "}
            <Link href={statePath(location)} className={PLACE_LINK}>
              {stateName}
            </Link>
            <span className={cn(hideCountryOnPhone && "max-md:hidden")}>
              ,{" "}
              <Link href={countryPath(location.countrySlug)} className={PLACE_LINK}>
                {countryName}
              </Link>
            </span>
            {now !== null && today && (
              <span className="tabular-nums text-ink-muted max-md:hidden">
                {" · "}
                {formatLocalDateLabel(today, "short")}, {formatTime(now, tz, preferences.timeFormat)}{" "}
                {formatTimeZoneName(tz, now)}
              </span>
            )}
          </p>
          <div className="flex shrink-0 items-center gap-2 md:hidden">{status}</div>
        </div>
      </div>

      <div className="mt-2.5 flex flex-col items-start gap-2 md:mt-0 xl:items-end">
        <div className="flex items-center gap-3 max-md:hidden">{status}</div>
        <DateNavigator />
      </div>
    </header>
  );
}

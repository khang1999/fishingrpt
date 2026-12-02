"use client";

import { useEffect, type ReactNode } from "react";

import { ForecastAnalytics } from "@/components/analytics/ForecastAnalytics";
import { IntegratedForecast } from "@/components/forecast/IntegratedForecast";
import { LocationHeader } from "@/components/location/LocationHeader";
import { AstronomySection } from "@/components/sections/AstronomySection";
import { FishingPeriodsTable } from "@/components/sections/FishingPeriodsTable";
import { TideEventTable } from "@/components/sections/TideEventTable";
import { WaterConditions } from "@/components/sections/WaterConditions";
import { WeatherSection } from "@/components/sections/WeatherSection";
import { WeeklyPlanner } from "@/components/sections/WeeklyPlanner";
import { WindSection } from "@/components/sections/WindSection";
import { DayConditions, PrimaryOverview } from "@/components/summary/ConditionsSummary";
import { LocationScope } from "@/lib/analytics/location-scope";
import { ReportDateProvider } from "@/lib/forecast/report-date";
import { ForecastProvider } from "@/lib/hooks/forecast";
import { usePreferences } from "@/lib/prefs/PreferencesProvider";
import type { Spot } from "@/lib/types";

/** `children` renders below the report sections, e.g. the static location description. */
export function LocationReport({ location, children }: { location: Spot; children?: ReactNode }) {
  const { hydrated, recordVisit } = usePreferences();

  // Wait for stored recents to load, or this visit would overwrite them
  useEffect(() => {
    if (hydrated) recordVisit(location.id);
  }, [hydrated, location.id, recordVisit]);

  return (
    <LocationScope location={location}>
      <ForecastProvider spotId={location.id}>
        <ReportDateProvider timeZone={location.timezone}>
          <ForecastAnalytics location={location} />
          <article className="mx-auto w-full max-w-[1480px] px-4 pb-24 pt-3 sm:px-5 md:px-8 md:pt-6 xl:px-12">
            <section
              id="overview"
              data-report-section
              tabIndex={-1}
              aria-labelledby="location-name"
              className="focus:outline-none"
            >
              <LocationHeader location={location} />
              <PrimaryOverview timeZone={location.timezone} />
              <IntegratedForecast timeZone={location.timezone}>
                <DayConditions timeZone={location.timezone} />
              </IntegratedForecast>
            </section>

            <TideEventTable />
            <FishingPeriodsTable />
            <WindSection />
            <WeatherSection />
            <WeeklyPlanner />
            <WaterConditions />
            <AstronomySection />
            {children}
          </article>
        </ReportDateProvider>
      </ForecastProvider>
    </LocationScope>
  );
}

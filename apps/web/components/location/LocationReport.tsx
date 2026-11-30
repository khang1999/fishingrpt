"use client";

import { useEffect } from "react";

import { IntegratedForecast } from "@/components/forecast/IntegratedForecast";
import { LocationHeader } from "@/components/location/LocationHeader";
import { SectionPlaceholder } from "@/components/status/SectionPlaceholder";
import { ConditionsSummary } from "@/components/summary/ConditionsSummary";
import type { DatasetName } from "@/lib/api";
import { ReportDateProvider } from "@/lib/forecast/report-date";
import { ForecastProvider } from "@/lib/hooks/forecast";
import { usePreferences } from "@/lib/prefs/PreferencesProvider";
import { REPORT_SECTIONS } from "@/lib/report-sections";
import type { Spot } from "@/lib/types";

/** Reserved heights keep layout stable once real section content replaces the placeholders. */
const SECTIONS: Record<string, { height: number; dataset: DatasetName }> = {
  tides: { height: 320, dataset: "tides" },
  "fishing-times": { height: 240, dataset: "astronomy" },
  wind: { height: 280, dataset: "weather" },
  weather: { height: 280, dataset: "weather" },
  "weekly-planner": { height: 360, dataset: "weather" },
  "water-conditions": { height: 200, dataset: "water" },
  astronomy: { height: 240, dataset: "astronomy" },
};

export function LocationReport({ location }: { location: Spot }) {
  const { hydrated, recordVisit } = usePreferences();

  // Wait for stored recents to load, or this visit would overwrite them
  useEffect(() => {
    if (hydrated) recordVisit(location.id);
  }, [hydrated, location.id, recordVisit]);

  return (
    <ForecastProvider spotId={location.id}>
      <ReportDateProvider timeZone={location.timezone}>
        <article className="mx-auto w-full max-w-[1120px] px-5 pb-24 pt-6 lg:px-10">
          <section
            id="overview"
            data-report-section
            tabIndex={-1}
            aria-labelledby="location-name"
            className="focus:outline-none"
          >
            <LocationHeader location={location} />
            <ConditionsSummary timeZone={location.timezone} />
            <IntegratedForecast timeZone={location.timezone} />
          </section>

          {REPORT_SECTIONS.slice(1).map(({ id, label }) => (
            <section
              key={id}
              id={id}
              data-report-section
              tabIndex={-1}
              aria-labelledby={`${id}-heading`}
              className="mt-10 border-t border-rule pt-6 focus:outline-none"
            >
              <h2 id={`${id}-heading`} className="text-base font-semibold text-ink">
                {label}
              </h2>
              <SectionPlaceholder
                height={SECTIONS[id].height}
                dataset={SECTIONS[id].dataset}
                label={label}
                className="mt-3"
              />
            </section>
          ))}
        </article>
      </ReportDateProvider>
    </ForecastProvider>
  );
}

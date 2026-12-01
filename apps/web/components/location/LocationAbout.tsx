import Link from "next/link";

import { DirectoryList } from "@/components/directory/DirectoryList";
import { SPOT_TYPE_LABELS, spotPath } from "@/lib/catalog";
import { cityPath, formatMiles, nearbySpots, statePath } from "@/lib/catalog/hierarchy";
import type { Spot } from "@/lib/types";

function coordinate(value: number, positive: string, negative: string): string {
  return `${Math.abs(value).toFixed(2)}° ${value >= 0 ? positive : negative}`;
}

function timeZoneName(timeZone: string): string {
  const part = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longGeneric" })
    .formatToParts(new Date())
    .find((p) => p.type === "timeZoneName");
  return part?.value ?? timeZone;
}

/**
 * Plain description below the report, rendered into the static HTML for search engines.
 * It states only catalog facts, so it stays true whatever data the report loads.
 */
export function LocationAbout({ location }: { location: Spot }) {
  const type = SPOT_TYPE_LABELS[location.type].toLowerCase();
  const article = /^[aeiou]/.test(type) ? "an" : "a";
  const nearby = nearbySpots(location);
  const { lat, lon } = location.coordinates;

  return (
    <>
      <section aria-labelledby="nearby-heading" className="mt-16 border-t border-rule pt-7">
        <h2 id="nearby-heading" className="text-lg font-semibold tracking-tight text-ink">
          Nearby fishing forecasts
        </h2>
        {nearby.length > 0 && (
          <div className="mt-4">
            <DirectoryList
              columns={3}
              items={nearby.map(({ spot, distanceKm }) => ({
                href: spotPath(spot),
                name: spot.name,
                detail: `${SPOT_TYPE_LABELS[spot.type]} · ${formatMiles(distanceKm)}`,
              }))}
            />
          </div>
        )}
        <p className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-sm">
          <Link href={cityPath(location)} className="text-accent hover:underline">
            All {location.cityName} fishing locations
          </Link>
          <Link href={statePath(location)} className="text-accent hover:underline">
            {location.stateName} fishing forecasts
          </Link>
        </p>
      </section>
      <section
        aria-labelledby="location-about-heading"
        className="mt-12 max-w-[680px] border-t border-rule pt-6 text-[13px] leading-relaxed text-ink-secondary"
      >
        <h2 id="location-about-heading" className="text-sm font-semibold text-ink">
          About this forecast
        </h2>
        <p className="mt-2">
          {location.name} is {article} {type} in {location.cityName}, {location.stateName}. This report shows predicted
          tides relative to mean lower low water (MLLW), solunar fishing periods, hourly wind and weather, and water
          conditions from nearby stations for the location at {coordinate(lat, "N", "S")}, {coordinate(lon, "E", "W")}.
          All times are in {timeZoneName(location.timezone)}.
        </p>
        <p className="mt-2">
          Fishing activity is a four-level rating of how many documented factors line up: tide movement, light and
          solunar periods. It is not a prediction of catch and not a safety rating. Providers, stations and methods are
          listed on{" "}
          <Link href="/data-sources/" className="text-accent underline underline-offset-2">
            Data sources
          </Link>
          .
        </p>
      </section>
    </>
  );
}

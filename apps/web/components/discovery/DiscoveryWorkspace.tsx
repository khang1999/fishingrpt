"use client";

import { LocateFixed, Map as MapIcon } from "lucide-react";
import Link from "next/link";

import { LocationSearch } from "@/components/search/LocationSearch";
import { SPOTS, SPOT_TYPE_LABELS, featuredCities, spotContext, spotPath, spotsInCity } from "@/lib/catalog";
import { cityPath } from "@/lib/catalog/hierarchy";
import { nearestSpots } from "@/lib/catalog/search";
import { formatDistance } from "@/lib/format/units";
import { usePreferences } from "@/lib/prefs/PreferencesProvider";
import { useUserLocation, userLocationMessage } from "@/lib/user-location";
import { cn } from "@/lib/utils";

import { FeaturedForecast } from "./FeaturedForecast";

const secondaryAction =
  "inline-flex h-9 items-center gap-2 rounded-md border border-rule px-3 text-[13px] text-ink-secondary hover:border-rule-strong hover:text-ink";

const groupHeading = "border-b border-rule pb-2 text-[11px] font-medium uppercase tracking-[0.06em] text-ink-muted";

function NearbyLocations() {
  const { state, coords } = useUserLocation();
  const { preferences } = usePreferences();
  const message = userLocationMessage(state);
  const unit = preferences.heightUnit === "ft" ? "mi" : "km";

  if (message) {
    return (
      <p id="nearby" role="status" className="mt-4 text-[13px] text-ink-secondary">
        {message}
      </p>
    );
  }
  if (!coords) return null;

  return (
    <section id="nearby" aria-labelledby="nearby-heading" className="mt-8">
      <h2 id="nearby-heading" className={groupHeading}>
        Nearest fishing locations
      </h2>
      <ul>
        {nearestSpots(coords, 5).map(({ spot, distanceKm }) => (
          <li key={spot.id} className="border-b border-rule">
            <Link href={spotPath(spot)} className="flex items-baseline gap-4 px-1 py-2 hover:bg-surface-muted">
              <span className="min-w-0 flex-1">
                <span className="font-medium text-ink">{spot.name}</span>
                <span className="ml-2 text-[13px] text-ink-muted">
                  {spotContext(spot)} · {SPOT_TYPE_LABELS[spot.type]}
                </span>
              </span>
              <span className="text-[13px] tabular-nums text-ink-secondary">{formatDistance(distanceKm, unit)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Location discovery: the first-visit homepage and /explore. */
export function DiscoveryWorkspace() {
  const { state, request } = useUserLocation();

  return (
    <div className="mx-auto w-full max-w-[880px] px-5 pb-20 pt-8 lg:px-10">
      <h1 className="text-xl font-semibold tracking-tight text-ink">Fishing forecasts</h1>
      <p className="mt-1 text-[13px] text-ink-secondary">
        Tides, fishing times, wind and weather for coastal fishing locations.
      </p>

      <LocationSearch size="large" className="mt-5" />

      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => void request()}
          aria-busy={state.status === "locating" || undefined}
          className={secondaryAction}
        >
          <LocateFixed aria-hidden className="size-4" strokeWidth={1.75} />
          {state.status === "locating" ? "Finding your location…" : "Use my location"}
        </button>
        <Link href="/map/" className={secondaryAction}>
          <MapIcon aria-hidden className="size-4" strokeWidth={1.75} />
          Explore on map
        </Link>
      </div>

      <NearbyLocations />

      <section aria-labelledby="destinations-heading" className="mt-10">
        <h2 id="destinations-heading" className={groupHeading}>
          Featured destinations
        </h2>
        <ul>
          {featuredCities().map((city) => (
            <li
              key={city.id}
              className="grid gap-x-6 gap-y-1 border-b border-rule px-1 py-2.5 sm:grid-cols-[220px_1fr]"
            >
              <Link href={cityPath(city)} className="text-[14px] font-medium text-ink hover:underline">
                {city.name}, {city.stateName}
              </Link>
              <span className="flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
                {spotsInCity(city.id).map((spot) => (
                  <Link key={spot.id} href={spotPath(spot)} className="text-accent hover:underline">
                    {spot.name}
                  </Link>
                ))}
              </span>
            </li>
          ))}
        </ul>
        <Link href="/us/" className="mt-3 inline-block px-1 text-[13px] text-accent hover:underline">
          All fishing locations by state
        </Link>
      </section>

      <FeaturedForecast />

      <section aria-labelledby="map-entry-heading" className="mt-10">
        <h2 id="map-entry-heading" className={groupHeading}>
          Explore by map
        </h2>
        <Link
          href="/map/"
          className={cn("mt-2 flex items-center gap-3 rounded-sm px-1 py-2 text-[13px] hover:bg-surface-muted")}
        >
          <MapIcon aria-hidden className="size-4 text-ink-muted" strokeWidth={1.75} />
          <span className="text-ink-secondary">
            Browse all {SPOTS.length} supported fishing locations on a map when you don&apos;t know a name to search
            for.
          </span>
        </Link>
      </section>
    </div>
  );
}

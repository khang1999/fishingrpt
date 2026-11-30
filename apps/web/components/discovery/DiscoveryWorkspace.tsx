import { ChevronRight, LocateFixed, Map as MapIcon } from "lucide-react";
import Link from "next/link";

import { LocationSearchInput } from "@/components/search/LocationSearchInput";
import {
  LOCATIONS,
  LOCATION_TYPE_LABELS,
  locationContext,
  locationPath,
} from "@/lib/catalog";

const secondaryAction =
  "inline-flex h-9 items-center gap-2 rounded-md border border-rule px-3 text-[13px] text-ink-secondary";

/** Location discovery: the first-visit homepage and /explore. */
export function DiscoveryWorkspace() {
  return (
    <div className="mx-auto w-full max-w-[880px] px-5 pb-20 pt-10 lg:px-10">
      <h1 className="text-xl font-semibold tracking-tight text-ink">Fishing forecasts</h1>
      <p className="mt-1 text-ink-secondary">
        Tides, fishing times, wind and weather for coastal fishing locations.
      </p>

      <LocationSearchInput size="large" className="mt-6" />

      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" aria-disabled className={`${secondaryAction} cursor-default opacity-50`}>
          <LocateFixed aria-hidden className="size-4" strokeWidth={1.75} />
          Use my location
        </button>
        <button type="button" aria-disabled className={`${secondaryAction} cursor-default opacity-50`}>
          <MapIcon aria-hidden className="size-4" strokeWidth={1.75} />
          Explore on map
        </button>
      </div>

      <section aria-labelledby="featured-heading" className="mt-12">
        <h2
          id="featured-heading"
          className="border-b border-rule pb-2 text-[11px] font-medium uppercase tracking-[0.06em] text-ink-muted"
        >
          Featured locations
        </h2>
        <ul>
          {LOCATIONS.map((location) => (
            <li key={location.id} className="border-b border-rule">
              <Link
                href={locationPath(location)}
                className="group flex items-center gap-4 px-1 py-3 hover:bg-surface-muted"
              >
                <span className="min-w-0 flex-1">
                  <span className="block font-medium text-ink">{location.name}</span>
                  <span className="block text-[13px] text-ink-muted">
                    {locationContext(location)}
                  </span>
                </span>
                <span className="text-[13px] text-ink-secondary">
                  {LOCATION_TYPE_LABELS[location.type]}
                </span>
                <ChevronRight
                  aria-hidden
                  className="size-4 text-ink-muted group-hover:text-ink"
                  strokeWidth={1.75}
                />
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

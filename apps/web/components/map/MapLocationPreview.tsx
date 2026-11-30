"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";

import { FavoriteLocationButton } from "@/components/location/FavoriteLocationButton";
import { SPOT_TYPE_LABELS, spotPath, spotsInCity } from "@/lib/catalog";
import type { Spot } from "@/lib/types";

/** Marker preview: identity and actions only; no forecast is fetched until the visitor opens it. */
export function MapLocationPreview({ spot, onSelectNearby }: { spot: Spot; onSelectNearby: (id: string) => void }) {
  const others = spotsInCity(spot.cityId).filter((s) => s.id !== spot.id);
  return (
    <div className="space-y-4">
      <div>
        <div className="flex items-center gap-1">
          <p className="text-[17px] font-semibold text-ink">{spot.name}</p>
          <FavoriteLocationButton spotId={spot.id} name={spot.name} />
        </div>
        <p className="text-[13px] text-ink-secondary">
          {spot.cityName}, {spot.stateName}, {spot.countryName}
        </p>
        <p className="mt-0.5 text-xs text-ink-muted">{SPOT_TYPE_LABELS[spot.type]}</p>
      </div>

      <Link
        href={spotPath(spot)}
        className="flex h-9 items-center justify-center gap-1.5 rounded-md bg-accent px-3 text-[13px] font-medium text-white hover:opacity-90"
      >
        Open forecast
        <ArrowRight aria-hidden className="size-4" strokeWidth={1.75} />
      </Link>

      {others.length > 0 && (
        <div>
          <h3 className="border-b border-rule pb-1 text-[11px] font-medium uppercase tracking-[0.06em] text-ink-muted">
            Also in {spot.cityName}
          </h3>
          <ul>
            {others.map((s) => (
              <li key={s.id} className="border-b border-rule">
                <button
                  type="button"
                  onClick={() => onSelectNearby(s.id)}
                  className="flex w-full items-baseline justify-between gap-3 py-1.5 text-left text-[13px] hover:text-accent"
                >
                  <span className="text-ink">{s.name}</span>
                  <span className="text-xs text-ink-muted">{SPOT_TYPE_LABELS[s.type]}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

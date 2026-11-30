"use client";

import { X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { getSpot, spotContext, spotPath } from "@/lib/catalog";
import { usePreferences } from "@/lib/prefs/PreferencesProvider";
import type { Spot } from "@/lib/types";
import { cn } from "@/lib/utils";

const RECENTS_COLLAPSED = 5;

function GroupHeading({ id, children }: { id: string; children: string }) {
  return (
    <h2 id={id} className="px-2 pb-1 text-[11px] font-medium uppercase tracking-[0.06em] text-ink-muted">
      {children}
    </h2>
  );
}

function LocationRow({ spot, current, onRemove }: { spot: Spot; current: boolean; onRemove?: () => void }) {
  return (
    <li className="group relative">
      <Link
        href={spotPath(spot)}
        aria-current={current ? "page" : undefined}
        className={cn(
          "block rounded-sm px-2 py-1 pr-7",
          current ? "nav-active bg-surface-sunken" : "hover:bg-surface-sunken/60",
        )}
      >
        <span className={cn("block truncate text-[13px]", current ? "font-medium text-ink" : "text-ink-secondary")}>
          {spot.name}
        </span>
        <span className="block truncate text-[11px] text-ink-muted">{spotContext(spot)}</span>
      </Link>
      {onRemove && (
        <button
          type="button"
          aria-label={`Remove ${spot.name} from favorites`}
          onClick={onRemove}
          className="absolute right-1 top-1.5 inline-flex size-5 items-center justify-center rounded-sm text-ink-muted opacity-0 hover:bg-surface hover:text-ink focus-visible:opacity-100 group-hover:opacity-100"
        >
          <X aria-hidden className="size-3.5" strokeWidth={1.75} />
        </button>
      )}
    </li>
  );
}

/** Favorites and recently viewed locations. Each group is hidden while it is empty. */
export function PersonalLocations({ currentId, shownId }: { currentId: string | null; shownId: string | null }) {
  const { favorites, recents, toggleFavorite, hydrated } = usePreferences();
  const [expanded, setExpanded] = useState(false);
  if (!hydrated) return null;

  const favoriteSpots = favorites.map(getSpot).filter((s): s is Spot => Boolean(s));
  const recentSpots = recents
    .filter((id) => id !== shownId)
    .map(getSpot)
    .filter((s): s is Spot => Boolean(s));
  const shownRecents = expanded ? recentSpots : recentSpots.slice(0, RECENTS_COLLAPSED);

  return (
    <>
      {favoriteSpots.length > 0 && (
        <nav aria-labelledby="sidebar-favorites" className="mt-4 border-t border-rule pt-3">
          <GroupHeading id="sidebar-favorites">Favorites</GroupHeading>
          <ul>
            {favoriteSpots.map((spot) => (
              <LocationRow
                key={spot.id}
                spot={spot}
                current={spot.id === currentId}
                onRemove={() => toggleFavorite(spot.id)}
              />
            ))}
          </ul>
        </nav>
      )}
      {recentSpots.length > 0 && (
        <nav aria-labelledby="sidebar-recents" className="mt-4 border-t border-rule pt-3">
          <GroupHeading id="sidebar-recents">Recently viewed</GroupHeading>
          <ul>
            {shownRecents.map((spot) => (
              <LocationRow key={spot.id} spot={spot} current={false} />
            ))}
          </ul>
          {recentSpots.length > RECENTS_COLLAPSED && (
            <button
              type="button"
              aria-expanded={expanded}
              onClick={() => setExpanded((v) => !v)}
              className="mt-0.5 rounded-sm px-2 py-1 text-xs text-ink-muted hover:text-ink"
            >
              {expanded ? "Show fewer" : `Show ${recentSpots.length - RECENTS_COLLAPSED} more`}
            </button>
          )}
        </nav>
      )}
    </>
  );
}

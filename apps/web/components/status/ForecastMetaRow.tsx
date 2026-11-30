"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { useId, useState } from "react";

import { formatAge, formatTimeZoneName } from "@/lib/format/time";
import { formatDistance } from "@/lib/format/units";
import type { DatasetState } from "@/lib/hooks/dataset-state";
import { usePreferences } from "@/lib/prefs/PreferencesProvider";
import type { TideData } from "@/lib/types";
import { cn } from "@/lib/utils";

import { sourceLines, type SourceItem } from "@/lib/forecast/sources";

/**
 * Compact provenance under the integrated forecast: time zone, how far away the tide
 * station is, and a disclosure with every provider and station.
 */
export function ForecastMetaRow({
  timeZone,
  now,
  tides,
  items,
}: {
  timeZone: string;
  now: number | null;
  tides: DatasetState<TideData>;
  items: SourceItem[];
}) {
  const { preferences } = usePreferences();
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const unit = preferences.heightUnit === "ft" ? "mi" : "km";

  const station = tides.status === "available" || tides.status === "stale" ? tides.meta.sources[0] : undefined;
  const stale = items.filter((i) => i.state.status === "stale");

  const facts = [
    now !== null ? `All times ${formatTimeZoneName(timeZone, now)}` : null,
    station
      ? station.isNearbyStation && station.distanceKm !== null
        ? `Tide station ${formatDistance(station.distanceKm, unit)} away`
        : "Tide station at this location"
      : null,
  ].filter((f): f is string => f !== null);

  return (
    <div className="text-xs text-ink-muted">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {facts.map((f) => (
          <span key={f} className="after:ml-2 after:content-['·']">
            {f}
          </span>
        ))}
        {stale.length > 0 && now !== null && (
          <span className="text-warning after:ml-2 after:text-ink-muted after:content-['·']">
            {stale
              .map((i) => {
                const fetched = "meta" in i.state ? Date.parse(i.state.meta.fetchedAt) : now;
                return `${i.label} out of date, updated ${formatAge(fetched, now)}`;
              })
              .join("; ")}
          </span>
        )}
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((v) => !v)}
          className="inline-flex items-center gap-0.5 rounded-sm hover:text-ink after:ml-2 after:text-ink-muted after:content-['·']"
        >
          Sources
          <ChevronDown aria-hidden className={cn("size-3.5 transition-transform", open && "rotate-180")} />
        </button>
        <Link href="/data-sources/" className="underline underline-offset-2 hover:text-ink">
          Data sources &amp; methodology
        </Link>
      </div>
      {open && (
        <ul id={panelId} className="mt-2 space-y-0.5 leading-relaxed">
          {sourceLines(items, now).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

"use client";

import { LocateFixed } from "lucide-react";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";

import { useContextPanel } from "@/components/shell/ContextPanel";
import { SPOTS, SPOT_TYPE_LABELS, getSpot, spotContext } from "@/lib/catalog";
import { usePreferences } from "@/lib/prefs/PreferencesProvider";
import type { Coordinates } from "@/lib/types";
import { useUserLocation, userLocationMessage } from "@/lib/user-location";

import { MapLocationPreview } from "./MapLocationPreview";

const ExploreMap = dynamic(() => import("./ExploreMap"), {
  ssr: false,
  loading: () => <div aria-hidden className="absolute inset-0 bg-surface-sunken/60" />,
});

/** /map: geographic exploration. Selecting a marker opens a preview in the contextual panel. */
export function MapWorkspace() {
  const { appearance, hydrated } = usePreferences();
  const { open, close } = useContextPanel();
  const { state, request } = useUserLocation();
  const [initialSpotId, setInitialSpotId] = useState<string | null | undefined>(undefined);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mapError, setMapError] = useState<string | null>(null);
  const [centerOn, setCenterOn] = useState<Coordinates | null>(null);

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("location");
    setInitialSpotId(id && getSpot(id) ? id : null);
  }, []);

  const select = useCallback((id: string) => setSelectedId(id), []);

  useEffect(() => {
    const spot = selectedId ? getSpot(selectedId) : undefined;
    if (!spot) return;
    open({
      title: "Fishing location",
      body: <MapLocationPreview spot={spot} onSelectNearby={select} />,
      onClose: () => setSelectedId(null),
    });
  }, [selectedId, open, select]);

  // The panel belongs to the map; leaving the map closes it
  useEffect(() => () => close(), [close]);

  const message = userLocationMessage(state);

  return (
    <div className="relative h-[calc(100dvh-var(--header-h))] w-full">
      <h1 className="sr-only">Fishing locations map</h1>
      {initialSpotId !== undefined && hydrated && !mapError && (
        <ExploreMap
          initialSpotId={initialSpotId}
          selectedId={selectedId}
          onSelect={select}
          appearance={appearance}
          userCoords={centerOn}
          onError={setMapError}
        />
      )}
      {mapError && (
        <div className="absolute inset-0 flex items-center justify-center bg-surface-muted text-[13px] text-ink-secondary">
          {mapError}
        </div>
      )}

      <div className="absolute left-3 top-3 flex flex-col items-start gap-2">
        <button
          type="button"
          onClick={async () => {
            const found = await request();
            if (found) setCenterOn({ ...found });
          }}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-rule-strong bg-surface px-2.5 text-[13px] text-ink-secondary hover:text-ink"
        >
          <LocateFixed aria-hidden className="size-4" strokeWidth={1.75} />
          {state.status === "locating" ? "Finding your location…" : "Center on my location"}
        </button>
        {message && (
          <p
            role="status"
            className="max-w-[280px] rounded-md border border-rule bg-surface px-2.5 py-1.5 text-xs text-ink-secondary"
          >
            {message}
          </p>
        )}
      </div>

      {/* Keyboard and screen reader access to every marker */}
      <nav
        aria-label="Map locations"
        className="sr-only focus-within:not-sr-only focus-within:absolute focus-within:bottom-3 focus-within:left-3 focus-within:max-h-[50%] focus-within:w-[280px] focus-within:overflow-y-auto focus-within:rounded-md focus-within:border focus-within:border-rule-strong focus-within:bg-surface focus-within:p-2"
      >
        <ul>
          {SPOTS.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => select(s.id)}
                aria-pressed={selectedId === s.id}
                className="w-full rounded-sm px-2 py-1 text-left text-[13px] text-ink hover:bg-surface-sunken"
              >
                {s.name}
                <span className="block text-xs text-ink-muted">
                  {spotContext(s)} · {SPOT_TYPE_LABELS[s.type]}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}

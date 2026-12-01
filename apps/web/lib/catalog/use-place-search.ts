"use client";

import { useEffect, useMemo, useState } from "react";

import { getSpot } from "./index";
import { loadPlaceIndex, searchPlaces, spotFromPlace, type PlaceIndex } from "./places";
import type { Coordinates, Spot } from "@/lib/types";

export interface PlaceMatch {
  spot: Spot;
  distanceKm: number | null;
}

/**
 * Searchable places beyond the curated catalog, for the same query. The index is fetched when
 * someone first types, not on page load; until it arrives (or if it fails) there are no extras
 * and curated results work as before.
 */
export function usePlaceSearch(query: string, near: Coordinates | null, limit = 6): PlaceMatch[] {
  const [index, setIndex] = useState<PlaceIndex | null>(null);
  const wanted = query.trim().length >= 2;

  useEffect(() => {
    if (!wanted || index) return;
    let live = true;
    loadPlaceIndex()
      .then((i) => live && setIndex(i))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [wanted, index]);

  return useMemo(() => {
    if (!wanted || !index) return [];
    return searchPlaces(index, query, { near, limit })
      .filter((r) => !getSpot(r.place.id))
      .map((r) => ({ spot: spotFromPlace(r.place), distanceKm: r.distanceKm }));
  }, [index, query, near, limit, wanted]);
}

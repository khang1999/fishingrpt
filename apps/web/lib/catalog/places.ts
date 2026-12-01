/**
 * Place index for dynamic rendering of non-curated locations.
 *
 * Places are indexed fishing locations that may not have dedicated static pages.
 * When a place is loaded via /place?id=xxx, it's converted to a Spot-compatible
 * object for rendering in LocationReport.
 */

import type { Spot, SpotType } from "@/lib/types";

import { getCatalogEntry, stateNameToCode } from "./index";
import stationsData from "./stations.json";
import searchIndex from "./places-search.json";

/** Compact place entry from places-search.json */
interface PlaceSearchEntry {
  id: string;
  name: string;
  type: string;
  state: string | null;
  lat: number;
  lon: number;
  curated: boolean;
}

/** Full place data with stations */
export interface PlaceData {
  id: string;
  name: string;
  type: SpotType;
  state: string | null;
  stateCode: string | null;
  lat: number;
  lon: number;
  timezone: string;
  curated: boolean;
  indexable: boolean;
}

const PLACES: PlaceSearchEntry[] = searchIndex as PlaceSearchEntry[];

const PLACES_BY_ID = new Map<string, PlaceSearchEntry>(PLACES.map((p) => [p.id, p]));

/** Look up timezone based on rough US region. Good enough for display. */
function guessTimezone(lat: number, lon: number): string {
  if (lon < -115) return "America/Los_Angeles"; // Pacific
  if (lon < -100) return "America/Denver"; // Mountain
  if (lon < -87) return "America/Chicago"; // Central
  return "America/New_York"; // Eastern
}

/** Get a place by ID from the search index. */
export function getPlace(id: string): PlaceData | null {
  const entry = PLACES_BY_ID.get(id);
  if (!entry) return null;

  // For curated spots, prefer the catalog entry which has full data
  const catalogEntry = getCatalogEntry(id);
  if (catalogEntry && catalogEntry.kind === "spot") {
    return {
      id: catalogEntry.id,
      name: catalogEntry.name,
      type: catalogEntry.type,
      state: catalogEntry.stateName,
      stateCode: catalogEntry.stateCode,
      lat: catalogEntry.coordinates.lat,
      lon: catalogEntry.coordinates.lon,
      timezone: catalogEntry.timezone,
      curated: true,
      indexable: catalogEntry.indexable,
    };
  }

  // Non-curated: use search index data
  const stateCode = entry.state ? stateNameToCode(entry.state) : null;
  return {
    id: entry.id,
    name: entry.name,
    type: (entry.type as SpotType) || "spot",
    state: entry.state,
    stateCode,
    lat: entry.lat,
    lon: entry.lon,
    timezone: guessTimezone(entry.lat, entry.lon),
    curated: entry.curated,
    indexable: false, // Non-curated places are never indexed
  };
}

/** Convert a PlaceData to a full Spot object for LocationReport. */
export function spotFromPlace(place: PlaceData): Spot {
  // Generate slugs from the place data
  const slug = place.id;
  const stateSlug = place.state?.toLowerCase().replace(/\s+/g, "-") ?? "unknown";

  return {
    kind: "spot",
    id: place.id,
    slug,
    name: place.name,
    type: place.type,
    cityId: "", // Dynamic places have no city association
    citySlug: "",
    cityName: "",
    countrySlug: "us",
    countryName: "United States",
    stateSlug,
    stateName: place.state ?? "Unknown",
    stateCode: place.stateCode ?? "XX",
    coordinates: { lat: place.lat, lon: place.lon },
    zipCodes: [],
    aliases: [],
    timezone: place.timezone,
    featured: false,
    indexable: place.indexable,
  };
}

/** Search places by text (for future use). */
export function searchPlaces(query: string, limit = 10): PlaceSearchEntry[] {
  const q = query.toLowerCase().trim();
  if (!q) return [];

  return PLACES.filter(
    (p) => p.name.toLowerCase().includes(q) || (p.state && p.state.toLowerCase().includes(q)),
  ).slice(0, limit);
}

/** Get stations for a place ID (for data quality display). */
export function getStationsForPlace(placeId: string) {
  return (stationsData as Record<string, unknown>)[placeId] ?? null;
}

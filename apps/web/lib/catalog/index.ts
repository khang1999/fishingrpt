import type { City, Spot, SpotType } from "@/lib/types";

import curated from "./generated/curated.json";

/**
 * The curated catalog: places with a page of their own. Generated from data/catalog/curated.json
 * by `python -m fishingrpt.catalog build`, which is also what the API reads. Edit that file, not this.
 */

const US = { countrySlug: "us", countryName: "United States" } as const;

interface CuratedCity {
  id: string;
  name: string;
  state: string;
  lat: number;
  lon: number;
  zipCodes: string[];
  featured: boolean;
  aliases: string[];
}

interface CuratedSpot {
  id: string;
  name: string;
  type: SpotType;
  city: string;
  lat: number;
  lon: number;
  zipCodes: string[];
  featured: boolean;
  aliases: string[];
  timezone: string;
  indexable: boolean;
}

const STATES = curated.states as Record<string, { name: string; slug: string }>;

function state(code: string) {
  const s = STATES[code];
  if (!s) throw new Error(`Unknown state ${code}`);
  return { stateSlug: s.slug, stateName: s.name, stateCode: code };
}

export const CITIES: readonly City[] = (curated.cities as CuratedCity[]).map((c) => ({
  kind: "city",
  id: c.id,
  citySlug: c.id,
  name: c.name,
  ...US,
  ...state(c.state),
  coordinates: { lat: c.lat, lon: c.lon },
  zipCodes: c.zipCodes,
  aliases: c.aliases,
  featured: c.featured,
}));

const cityById = new Map(CITIES.map((c) => [c.id, c]));

export const SPOTS: readonly Spot[] = (curated.spots as CuratedSpot[]).map((s) => {
  const parent = cityById.get(s.city);
  if (!parent) throw new Error(`Unknown city ${s.city} for spot ${s.id}`);
  return {
    kind: "spot",
    id: s.id,
    slug: s.id,
    name: s.name,
    type: s.type,
    cityId: parent.id,
    citySlug: parent.citySlug,
    cityName: parent.name,
    countrySlug: parent.countrySlug,
    countryName: parent.countryName,
    stateSlug: parent.stateSlug,
    stateName: parent.stateName,
    stateCode: parent.stateCode,
    coordinates: { lat: s.lat, lon: s.lon },
    zipCodes: s.zipCodes,
    aliases: s.aliases,
    timezone: s.timezone,
    featured: s.featured,
    indexable: s.indexable,
  };
});

export const SPOT_TYPE_LABELS: Record<SpotType, string> = {
  inlet: "Inlet",
  beach: "Beach",
  pier: "Pier",
  bay: "Bay",
  harbor: "Harbor",
  bridge: "Bridge",
  waterway: "Waterway",
  point: "Point",
};

export const FEATURED_SPOT_ID = "rudee-inlet";

const spotById = new Map(SPOTS.map((s) => [s.id, s]));

export function getSpot(id: string): Spot | undefined {
  return spotById.get(id);
}

export function getCity(id: string): City | undefined {
  return cityById.get(id);
}

export function indexableSpots(): Spot[] {
  return SPOTS.filter((s) => s.indexable);
}

export function spotsInCity(cityId: string): Spot[] {
  return SPOTS.filter((s) => s.cityId === cityId);
}

export function featuredCities(): City[] {
  return CITIES.filter((c) => c.featured);
}

export function spotPath(spot: Spot): string {
  if (spot.dynamic) return `/place/?id=${encodeURIComponent(spot.id)}`;
  return `/${spot.countrySlug}/${spot.stateSlug}/${spot.citySlug}/${spot.slug}/`;
}

/** "Virginia Beach, Virginia" */
export function spotContext(spot: Spot): string {
  return [spot.cityName, spot.stateName].filter(Boolean).join(", ");
}

export function cityContext(city: City): string {
  return `${city.stateName}, ${city.countryName}`;
}

export function findSpotBySlugs(country: string, state: string, citySlug: string, slug: string): Spot | undefined {
  return SPOTS.find(
    (s) => s.countrySlug === country && s.stateSlug === state && s.citySlug === citySlug && s.slug === slug,
  );
}

export function findSpotByPathname(pathname: string): Spot | undefined {
  const parts = pathname.split("/").filter(Boolean);
  if (parts.length !== 4) return undefined;
  const [country, state, citySlug, slug] = parts;
  return findSpotBySlugs(country, state, citySlug, slug);
}

/** Look up a catalog entry (city or spot) by ID. */
export function getCatalogEntry(id: string): City | Spot | undefined {
  return spotById.get(id) ?? cityById.get(id);
}

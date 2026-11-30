import { distanceKm } from "@/lib/geo";
import type { City, Spot } from "@/lib/types";

import { CITIES, SPOTS, spotPath, spotsInCity } from "./index";

export interface Crumb {
  name: string;
  path: string;
}

export interface StateGroup {
  countrySlug: string;
  countryName: string;
  stateSlug: string;
  stateName: string;
  stateCode: string;
  cities: City[];
}

const byName = <T extends { name: string }>(a: T, b: T) => a.name.localeCompare(b.name);

export const countryPath = (countrySlug: string) => `/${countrySlug}/`;
export const statePath = (p: { countrySlug: string; stateSlug: string }) => `/${p.countrySlug}/${p.stateSlug}/`;
export const cityPath = (p: { countrySlug: string; stateSlug: string; citySlug: string }) =>
  `/${p.countrySlug}/${p.stateSlug}/${p.citySlug}/`;

export function countries(): { countrySlug: string; countryName: string }[] {
  const seen = new Map(CITIES.map((c) => [c.countrySlug, c.countryName]));
  return [...seen].map(([countrySlug, countryName]) => ({ countrySlug, countryName }));
}

/** States that have at least one city, alphabetically, each with its cities alphabetically. */
export function statesInCountry(countrySlug: string): StateGroup[] {
  const groups = new Map<string, StateGroup>();
  for (const city of CITIES.filter((c) => c.countrySlug === countrySlug)) {
    const group = groups.get(city.stateSlug) ?? {
      countrySlug: city.countrySlug,
      countryName: city.countryName,
      stateSlug: city.stateSlug,
      stateName: city.stateName,
      stateCode: city.stateCode,
      cities: [],
    };
    group.cities.push(city);
    groups.set(city.stateSlug, group);
  }
  return [...groups.values()]
    .map((g) => ({ ...g, cities: g.cities.sort(byName) }))
    .sort((a, b) => a.stateName.localeCompare(b.stateName));
}

export function findState(countrySlug: string, stateSlug: string): StateGroup | undefined {
  return statesInCountry(countrySlug).find((s) => s.stateSlug === stateSlug);
}

export function findCity(countrySlug: string, stateSlug: string, citySlug: string): City | undefined {
  return CITIES.find((c) => c.countrySlug === countrySlug && c.stateSlug === stateSlug && c.citySlug === citySlug);
}

/** Spots in a city, alphabetically. */
export function citySpots(city: City): Spot[] {
  return spotsInCity(city.id).sort(byName);
}

/** "1 fishing location", "3 fishing locations" */
export function locationCount(n: number): string {
  return `${n} fishing location${n === 1 ? "" : "s"}`;
}

export function stateCrumbs(
  state: Pick<StateGroup, "countrySlug" | "countryName" | "stateSlug" | "stateName">,
): Crumb[] {
  return [
    { name: state.countryName, path: countryPath(state.countrySlug) },
    { name: state.stateName, path: statePath(state) },
  ];
}

export function cityCrumbs(city: City): Crumb[] {
  return [...stateCrumbs(city), { name: city.name, path: cityPath(city) }];
}

export function spotCrumbs(spot: Spot): Crumb[] {
  return [
    ...stateCrumbs(spot),
    { name: spot.cityName, path: cityPath(spot) },
    { name: spot.name, path: spotPath(spot) },
  ];
}

export interface NearbySpot {
  spot: Spot;
  distanceKm: number;
}

/**
 * Other spots by distance: every spot in the same city, then spots elsewhere within
 * `radiusKm`, up to `limit` in total.
 */
export function nearbySpots(spot: Spot, { limit = 8, radiusKm = 160 } = {}): NearbySpot[] {
  return SPOTS.filter((s) => s.id !== spot.id)
    .map((s) => ({ spot: s, distanceKm: distanceKm(spot.coordinates, s.coordinates) }))
    .filter((n) => n.spot.cityId === spot.cityId || n.distanceKm <= radiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, limit);
}

/** Other cities by distance from this one. */
export function nearbyCities(city: City, limit = 4): { city: City; distanceKm: number }[] {
  return CITIES.filter((c) => c.id !== city.id)
    .map((c) => ({ city: c, distanceKm: distanceKm(city.coordinates, c.coordinates) }))
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, limit);
}

/** Whole miles, at least 1: "4 mi". Directory pages are prerendered, so they can't follow the unit preference. */
export function formatMiles(km: number): string {
  return `${Math.max(1, Math.round(km / 1.609344))} mi`;
}

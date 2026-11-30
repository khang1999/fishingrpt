export type LocationType =
  | "city"
  | "inlet"
  | "beach"
  | "pier"
  | "bay"
  | "harbor"
  | "waterway";

export const LOCATION_TYPE_LABELS: Record<LocationType, string> = {
  city: "City",
  inlet: "Inlet",
  beach: "Beach",
  pier: "Pier",
  bay: "Bay",
  harbor: "Harbor",
  waterway: "Waterway",
};

export interface CatalogLocation {
  id: string;
  name: string;
  type: LocationType;
  countrySlug: string;
  countryName: string;
  stateSlug: string;
  stateName: string;
  citySlug: string;
  cityName: string;
  slug: string;
}

export const LOCATIONS: readonly CatalogLocation[] = [
  {
    id: "rudee-inlet",
    name: "Rudee Inlet",
    type: "inlet",
    countrySlug: "us",
    countryName: "United States",
    stateSlug: "virginia",
    stateName: "Virginia",
    citySlug: "virginia-beach",
    cityName: "Virginia Beach",
    slug: "rudee-inlet",
  },
];

export function locationPath(location: CatalogLocation): string {
  return `/${location.countrySlug}/${location.stateSlug}/${location.citySlug}/${location.slug}/`;
}

export function locationContext(location: CatalogLocation): string {
  return `${location.cityName}, ${location.stateName}`;
}

export function findLocationBySlugs(
  country: string,
  state: string,
  city: string,
  slug: string,
): CatalogLocation | undefined {
  return LOCATIONS.find(
    (l) =>
      l.countrySlug === country &&
      l.stateSlug === state &&
      l.citySlug === city &&
      l.slug === slug,
  );
}

export function findLocationByPathname(
  pathname: string,
): CatalogLocation | undefined {
  const parts = pathname.split("/").filter(Boolean);
  if (parts.length !== 4) return undefined;
  const [country, state, city, slug] = parts;
  return findLocationBySlugs(country, state, city, slug);
}

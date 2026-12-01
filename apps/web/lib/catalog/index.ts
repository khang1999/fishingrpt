import type { City, Spot, SpotType } from "@/lib/types";

const US = { countrySlug: "us", countryName: "United States" } as const;

const STATES = {
  VA: { stateSlug: "virginia", stateName: "Virginia" },
  MD: { stateSlug: "maryland", stateName: "Maryland" },
  NC: { stateSlug: "north-carolina", stateName: "North Carolina" },
  FL: { stateSlug: "florida", stateName: "Florida" },
  TX: { stateSlug: "texas", stateName: "Texas" },
  NY: { stateSlug: "new-york", stateName: "New York" },
  CA: { stateSlug: "california", stateName: "California" },
} as const;

type StateCode = keyof typeof STATES;

function city(
  citySlug: string,
  name: string,
  state: StateCode,
  lat: number,
  lon: number,
  zipCodes: string[],
  featured: boolean,
  aliases: string[] = [],
): City {
  return {
    kind: "city",
    id: citySlug,
    citySlug,
    name,
    ...US,
    ...STATES[state],
    stateCode: state,
    coordinates: { lat, lon },
    zipCodes,
    aliases,
    featured,
  };
}

export const CITIES: readonly City[] = [
  city(
    "virginia-beach",
    "Virginia Beach",
    "VA",
    36.8529,
    -75.978,
    ["23451", "23452", "23454", "23455", "23456", "23462"],
    true,
  ),
  city(
    "outer-banks",
    "Outer Banks",
    "NC",
    35.5585,
    -75.4665,
    ["27943", "27948", "27949", "27954", "27959", "27968"],
    true,
    ["OBX"],
  ),
  city("key-west", "Key West", "FL", 24.5551, -81.78, ["33040", "33041"], true),
  city("galveston", "Galveston", "TX", 29.3013, -94.7977, ["77550", "77551", "77554"], true),
  city("montauk", "Montauk", "NY", 41.0359, -71.9545, ["11954"], true),
  city("san-diego", "San Diego", "CA", 32.7157, -117.1611, ["92101", "92106", "92107", "92109"], true),
  city("ocean-city", "Ocean City", "MD", 38.3365, -75.0849, ["21842"], false),
];

const cityById = new Map(CITIES.map((c) => [c.id, c]));

function spot(
  slug: string,
  name: string,
  type: SpotType,
  cityId: string,
  lat: number,
  lon: number,
  zipCodes: string[],
  timezone: string,
  {
    featured = false,
    aliases = [],
    indexable = true,
  }: { featured?: boolean; aliases?: string[]; indexable?: boolean } = {},
): Spot {
  const parent = cityById.get(cityId);
  if (!parent) throw new Error(`Unknown city ${cityId} for spot ${slug}`);
  return {
    kind: "spot",
    id: slug,
    slug,
    name,
    type,
    cityId,
    citySlug: parent.citySlug,
    cityName: parent.name,
    countrySlug: parent.countrySlug,
    countryName: parent.countryName,
    stateSlug: parent.stateSlug,
    stateName: parent.stateName,
    stateCode: parent.stateCode,
    coordinates: { lat, lon },
    zipCodes,
    aliases,
    timezone,
    featured,
    indexable,
  };
}

const EASTERN = "America/New_York";

export const SPOTS: readonly Spot[] = [
  spot("rudee-inlet", "Rudee Inlet", "inlet", "virginia-beach", 36.8306, -75.969, ["23451"], EASTERN, {
    featured: true,
  }),
  spot("lynnhaven-inlet", "Lynnhaven Inlet", "inlet", "virginia-beach", 36.906, -76.092, ["23455"], EASTERN),
  spot(
    "virginia-beach-oceanfront",
    "Virginia Beach Oceanfront",
    "beach",
    "virginia-beach",
    36.853,
    -75.976,
    ["23451"],
    EASTERN,
    { aliases: ["Boardwalk"] },
  ),
  spot(
    "virginia-beach-fishing-pier",
    "Virginia Beach Fishing Pier",
    "pier",
    "virginia-beach",
    36.8478,
    -75.9718,
    ["23451"],
    EASTERN,
  ),
  spot("sandbridge-beach", "Sandbridge Beach", "beach", "virginia-beach", 36.733, -75.939, ["23456"], EASTERN),
  spot(
    "chesapeake-bay-bridge-tunnel",
    "Chesapeake Bay Bridge-Tunnel",
    "bridge",
    "virginia-beach",
    36.9667,
    -76.1139,
    ["23455"],
    EASTERN,
    { aliases: ["CBBT", "Bridge Tunnel"] },
  ),
  spot("ocean-city-inlet", "Ocean City Inlet", "inlet", "ocean-city", 38.3243, -75.086, ["21842"], EASTERN),
  spot("oregon-inlet", "Oregon Inlet", "inlet", "outer-banks", 35.77, -75.53, ["27959"], EASTERN),
  spot("hatteras-inlet", "Hatteras Inlet", "inlet", "outer-banks", 35.198, -75.755, ["27943"], EASTERN),
  spot("key-west-harbor", "Key West Harbor", "harbor", "key-west", 24.556, -81.808, ["33040"], EASTERN),
  spot("san-luis-pass", "San Luis Pass", "inlet", "galveston", 29.083, -95.119, ["77554"], "America/Chicago"),
  spot("montauk-harbor", "Montauk Harbor", "harbor", "montauk", 41.077, -71.937, ["11954"], EASTERN),
  spot("mission-bay", "Mission Bay", "bay", "san-diego", 32.768, -117.228, ["92109"], "America/Los_Angeles"),
];

export const SPOT_TYPE_LABELS: Record<SpotType, string> = {
  inlet: "Inlet",
  beach: "Beach",
  pier: "Pier",
  bay: "Bay",
  harbor: "Harbor",
  bridge: "Bridge",
  waterway: "Waterway",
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
  return `/${spot.countrySlug}/${spot.stateSlug}/${spot.citySlug}/${spot.slug}/`;
}

/** "Virginia Beach, Virginia" */
export function spotContext(spot: Spot): string {
  return `${spot.cityName}, ${spot.stateName}`;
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

/** Convert state name to state code. */
export function stateNameToCode(stateName: string): string | null {
  const lower = stateName.toLowerCase();
  for (const [code, data] of Object.entries(STATES)) {
    if (data.stateName.toLowerCase() === lower) return code;
  }
  return null;
}

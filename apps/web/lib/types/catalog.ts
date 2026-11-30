export interface Coordinates {
  lat: number;
  lon: number;
}

export type SpotType =
  | "inlet"
  | "beach"
  | "pier"
  | "bay"
  | "harbor"
  | "bridge"
  | "waterway";

interface Place {
  id: string;
  name: string;
  countrySlug: string;
  countryName: string;
  stateSlug: string;
  stateName: string;
  coordinates: Coordinates;
  zipCodes: string[];
}

/** A city or coastal region. It has no forecast of its own; it groups fishing spots. */
export interface City extends Place {
  kind: "city";
  citySlug: string;
  featured: boolean;
}

/** A specific fishing location with a forecast and a URL. */
export interface Spot extends Place {
  kind: "spot";
  type: SpotType;
  cityId: string;
  citySlug: string;
  cityName: string;
  slug: string;
  /** IANA timezone; every time on the report is shown in it. */
  timezone: string;
  featured: boolean;
}

export type CatalogEntry = City | Spot;

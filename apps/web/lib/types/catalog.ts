export interface Coordinates {
  lat: number;
  lon: number;
}

export type SpotType = "inlet" | "beach" | "pier" | "bay" | "harbor" | "bridge" | "waterway" | "point";

interface Place {
  id: string;
  name: string;
  countrySlug: string;
  countryName: string;
  stateSlug: string;
  stateName: string;
  /** Two-letter postal abbreviation, e.g. "VA". */
  stateCode: string;
  coordinates: Coordinates;
  zipCodes: string[];
  /** Local names people search for that are not part of the official name. */
  aliases: string[];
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
  /**
   * Whether search engines may index the location page. Only locations with genuinely
   * useful forecast data should be; others still have a page and appear in search.
   */
  indexable: boolean;
  /**
   * A searchable place with no page of its own: it is shown at /place/?id= from the search
   * index, never in the sitemap. Curated spots are not dynamic.
   */
  dynamic?: boolean;
}

export type CatalogEntry = City | Spot;

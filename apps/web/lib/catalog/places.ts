/**
 * The searchable tier: every place in the generated index, most with no page of their own.
 *
 * The index is a static file (public/places-search.json) fetched the first time someone
 * searches or opens /place/, so the 100 KB or so it costs gzipped is not in any page bundle.
 * Curated places are not in it; they come from the bundled catalog and have their own pages.
 */

import type { Spot, SpotType } from "@/lib/types";
import { distanceKm } from "@/lib/geo";

import { SPOT_TYPE_LABELS } from "./index";
import { editDistance, normalize } from "./search";

export const PLACE_INDEX_URL = "/places-search.json";

/** One row of places-search.json: id, name, type, state, lat, lon, time zone index, validated, city. */
type Row = [string, string, SpotType, string, number, number, number, 0 | 1, string];

interface Payload {
  v: 1;
  states: Record<string, string>;
  tz: string[];
  places: Row[];
}

export interface PlaceEntry {
  id: string;
  name: string;
  type: SpotType;
  stateCode: string;
  stateName: string;
  city: string;
  lat: number;
  lon: number;
  timezone: string;
  /** Has a reliable tide station, so its forecast is complete enough to recommend. */
  validated: boolean;
  /** Normalized for matching. */
  key: string;
  nameTokens: string[];
  contextTokens: string[];
}

export interface PlaceIndex {
  entries: PlaceEntry[];
  byId: Map<string, PlaceEntry>;
}

/** What people call things when fishing, mapped to the type words in the index. */
const SYNONYMS: Record<string, string[]> = {
  pier: ["wharf", "dock", "jetty"],
  inlet: ["pass", "cut", "jetty", "jetties", "gut"],
  bay: ["sound", "cove", "lagoon"],
  harbor: ["harbour", "marina", "port"],
  beach: ["surf", "shore", "oceanfront"],
  bridge: ["causeway", "tunnel"],
  waterway: ["creek", "river", "canal", "channel"],
  point: ["cape", "head", "spit"],
};

const tokens = (text: string) => normalize(text).split(" ").filter(Boolean);

function toEntry(row: Row, payload: Payload): PlaceEntry {
  const [id, name, type, state, lat, lon, tz, validated, city] = row;
  const stateName = payload.states[state] ?? state;
  return {
    id,
    name,
    type,
    stateCode: state,
    stateName,
    city,
    lat,
    lon,
    timezone: payload.tz[tz],
    validated: validated === 1,
    key: normalize(name),
    nameTokens: tokens(name),
    contextTokens: [
      ...tokens(city),
      ...tokens(stateName),
      state.toLowerCase(),
      ...tokens(SPOT_TYPE_LABELS[type] ?? type),
      ...(SYNONYMS[type] ?? []),
    ],
  };
}

let loading: Promise<PlaceIndex> | null = null;

/** Fetch and index the place list once per page load; a failed fetch is retried next time. */
export function loadPlaceIndex(): Promise<PlaceIndex> {
  if (!loading) {
    loading = fetch(PLACE_INDEX_URL)
      .then((r) => {
        if (!r.ok) throw new Error(`Place index: HTTP ${r.status}`);
        return r.json() as Promise<Payload>;
      })
      .then((payload) => buildIndex(payload))
      .catch((e) => {
        loading = null;
        throw e;
      });
  }
  return loading;
}

export function buildIndex(payload: Payload): PlaceIndex {
  const entries = payload.places.map((row) => toEntry(row, payload));
  return { entries, byId: new Map(entries.map((e) => [e.id, e])) };
}

function tokenScore(query: string, candidate: string, typos: boolean): number {
  if (candidate === query) return 1;
  if (candidate.startsWith(query)) return 0.9;
  if (typos && query.length >= 5 && Math.abs(candidate.length - query.length) <= 1) {
    if (editDistance(query, candidate) <= 1) return 0.6;
  }
  return 0;
}

function score(entry: PlaceEntry, query: string, queryTokens: string[], typos: boolean): number {
  if (entry.key === query) return 100;
  if (entry.key.startsWith(query)) return 92;
  let total = 0;
  let nameHits = 0;
  for (const qt of queryTokens) {
    let inName = 0;
    for (const t of entry.nameTokens) inName = Math.max(inName, tokenScore(qt, t, typos));
    let inContext = 0;
    for (const t of entry.contextTokens) inContext = Math.max(inContext, tokenScore(qt, t, false) * 0.8);
    const best = Math.max(inName, inContext);
    if (best === 0) return 0;
    if (inName >= inContext) nameHits++;
    total += best;
  }
  const s = 40 + (40 * total) / queryTokens.length;
  // "virginia beach" matches every place in Virginia Beach; a name match must outrank that
  return nameHits === 0 ? Math.min(s, 60) : s;
}

export interface PlaceResult {
  place: PlaceEntry;
  score: number;
  distanceKm: number | null;
}

/**
 * Best matches first. Places with a forecast outrank those without, then nearer to the visitor.
 * Typo tolerance is a second pass, only when exact and prefix matching finds few results.
 */
export function searchPlaces(
  index: PlaceIndex,
  rawQuery: string,
  options: { near?: { lat: number; lon: number } | null; limit?: number } = {},
): PlaceResult[] {
  const query = normalize(rawQuery);
  if (query.length < 2) return [];
  const queryTokens = query.split(" ");
  const limit = options.limit ?? 8;
  const near = options.near ?? null;

  const run = (typos: boolean) => {
    const out: PlaceResult[] = [];
    for (const place of index.entries) {
      const s = score(place, query, queryTokens, typos);
      if (s > 0) {
        out.push({
          place,
          score: s + (place.validated ? 6 : 0),
          distanceKm: near ? distanceKm(near, { lat: place.lat, lon: place.lon }) : null,
        });
      }
    }
    return out;
  };
  let found = run(false);
  if (found.length < 5) found = run(true);
  return found
    .sort(
      (a, b) =>
        b.score - a.score ||
        (a.distanceKm ?? 0) - (b.distanceKm ?? 0) ||
        a.place.name.localeCompare(b.place.name) ||
        a.place.id.localeCompare(b.place.id),
    )
    .slice(0, limit);
}

/** A searchable place as a Spot, for the report and the search list. */
export function spotFromPlace(place: PlaceEntry): Spot {
  return {
    kind: "spot",
    id: place.id,
    slug: place.id,
    name: place.name,
    type: place.type,
    cityId: "",
    citySlug: "",
    cityName: place.city,
    countrySlug: "us",
    countryName: "United States",
    stateSlug: place.stateName.toLowerCase().replace(/\s+/g, "-"),
    stateName: place.stateName,
    stateCode: place.stateCode,
    coordinates: { lat: place.lat, lon: place.lon },
    zipCodes: [],
    aliases: [],
    timezone: place.timezone,
    featured: false,
    indexable: false,
    dynamic: true,
  };
}

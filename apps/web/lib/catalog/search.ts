import { distanceKm } from "@/lib/geo";
import type { CatalogEntry, Coordinates } from "@/lib/types";

import { CITIES, SPOTS, SPOT_TYPE_LABELS } from "./index";

export interface SearchResult {
  entry: CatalogEntry;
  score: number;
  distanceKm: number | null;
}

const STATE_ABBREVIATIONS: Record<string, string> = {
  virginia: "va",
  maryland: "md",
  "north-carolina": "nc",
  florida: "fl",
  texas: "tx",
  "new-york": "ny",
  california: "ca",
};

/** Local names people search for that are not part of the official name. */
const ALIASES: Record<string, string[]> = {
  "outer-banks": ["obx"],
  "chesapeake-bay-bridge-tunnel": ["cbbt", "bridge tunnel"],
  "virginia-beach-oceanfront": ["boardwalk"],
};

export function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Optimal string alignment distance: Levenshtein plus adjacent transpositions. */
export function editDistance(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
  }
  return d[a.length][b.length];
}

interface IndexedEntry {
  entry: CatalogEntry;
  name: string;
  nameTokens: string[];
  contextTokens: string[];
  zipCodes: string[];
}

const tokens = (text: string) => normalize(text).split(" ").filter(Boolean);

const INDEX: IndexedEntry[] = [...CITIES, ...SPOTS].map((entry) => {
  const context =
    entry.kind === "spot" ? [entry.cityName, entry.stateName, SPOT_TYPE_LABELS[entry.type]] : [entry.stateName, "city"];
  return {
    entry,
    name: normalize(entry.name),
    nameTokens: [...tokens(entry.name), ...(ALIASES[entry.id] ?? []).flatMap(tokens)],
    contextTokens: [...context.flatMap(tokens), STATE_ABBREVIATIONS[entry.stateSlug] ?? ""].filter(Boolean),
    zipCodes: entry.zipCodes,
  };
});

function allowedTypos(token: string): number {
  if (token.length >= 7) return 2;
  if (token.length >= 4) return 1;
  return 0;
}

/** How well one query token matches one candidate token, 0–1. */
function tokenMatch(query: string, candidate: string): number {
  if (candidate === query) return 1;
  if (candidate.startsWith(query)) return 0.9;
  const typos = allowedTypos(query);
  if (typos === 0) return 0;
  if (editDistance(query, candidate) <= typos) return 0.65;
  // The visitor may still be typing: compare against the same-length start of the candidate
  if (candidate.length > query.length && editDistance(query, candidate.slice(0, query.length)) <= typos) return 0.55;
  return 0;
}

function scoreEntry(item: IndexedEntry, query: string, queryTokens: string[]): number {
  if (/^\d{3,5}$/.test(query)) {
    const city = item.entry.kind === "city" ? 1 : 0;
    if (item.zipCodes.includes(query)) return 100 + city;
    if (item.zipCodes.some((z) => z.startsWith(query))) return 80 + city;
    return 0;
  }

  if (item.name === query) return 100;
  if (item.name.startsWith(query)) return 92;
  if (item.name.includes(` ${query}`)) return 85;

  let total = 0;
  let nameHits = 0;
  for (const qt of queryTokens) {
    const inName = Math.max(0, ...item.nameTokens.map((t) => tokenMatch(qt, t)));
    const inContext = Math.max(0, ...item.contextTokens.map((t) => tokenMatch(qt, t) * 0.8));
    const best = Math.max(inName, inContext);
    if (best === 0) return 0;
    if (inName >= inContext) nameHits++;
    total += best;
  }
  const score = 40 + (40 * total) / queryTokens.length;
  // Matching only the context ("virginia beach" against Rudee Inlet) ranks below a direct name match
  return nameHits === 0 ? Math.min(score, 60) : score;
}

export function searchCatalog(
  rawQuery: string,
  options: { near?: Coordinates | null; limit?: number } = {},
): SearchResult[] {
  const query = normalize(rawQuery);
  if (!query) return [];
  const queryTokens = query.split(" ");
  const near = options.near ?? null;

  return INDEX.map((item) => ({
    entry: item.entry,
    score: scoreEntry(item, query, queryTokens),
    distanceKm: near ? distanceKm(near, item.entry.coordinates) : null,
  }))
    .filter((r) => r.score > 0)
    .sort(
      (a, b) =>
        b.score - a.score ||
        (a.distanceKm ?? 0) - (b.distanceKm ?? 0) ||
        Number(b.entry.featured) - Number(a.entry.featured) ||
        a.entry.name.localeCompare(b.entry.name),
    )
    .slice(0, options.limit ?? 8);
}

/** Fishing spots ordered by distance from a point. */
export function nearestSpots(near: Coordinates, limit = 5): { spot: (typeof SPOTS)[number]; distanceKm: number }[] {
  return SPOTS.map((spot) => ({ spot, distanceKm: distanceKm(near, spot.coordinates) }))
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, limit);
}

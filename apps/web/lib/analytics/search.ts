import type { SearchSource } from "./events";
import { track } from "./track";

export interface SearchSession {
  started: boolean;
  reportedQuery: string;
}

export type SearchSignal = "location_search_started" | "location_search_completed" | "location_search_no_results";

export const SEARCH_SETTLE_MS = 600;

/**
 * One search gesture: a start when typing begins, then a single settled result.
 * The query itself is never returned.
 */
export function noteSearchQuery(session: SearchSession, query: string, resultCount: number): SearchSignal[] {
  const q = query.trim();
  if (!q) {
    session.started = false;
    session.reportedQuery = "";
    return [];
  }
  const signals: SearchSignal[] = [];
  if (!session.started) {
    session.started = true;
    signals.push("location_search_started");
  }
  if (session.reportedQuery === q) return signals;
  session.reportedQuery = q;
  signals.push(resultCount === 0 ? "location_search_no_results" : "location_search_completed");
  return signals;
}

export function selectionSource(optionKey: string, query: string, expandedCity: boolean): SearchSource {
  if (optionKey.startsWith("recent:")) return "recent";
  if (optionKey.startsWith("favorite:")) return "favorite";
  if (expandedCity || optionKey.startsWith("city:")) return "city";
  if (query.trim()) return "typed";
  return "featured";
}

export function commitSettledSearch(session: SearchSession, query: string, resultCount: number): void {
  for (const signal of noteSearchQuery(session, query, resultCount)) {
    if (signal === "location_search_started") track(signal, { search_source: "typed" });
    else if (signal === "location_search_no_results") {
      track(signal, { search_result_count: 0, search_source: "typed" });
    } else track(signal, { search_result_count: resultCount, search_source: "typed" });
  }
}

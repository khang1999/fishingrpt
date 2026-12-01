import { addDays, formatLocalDateLabel, todayIn } from "@/lib/format/time";
import type { Spot } from "@/lib/types";

/**
 * Checks on a finished static build, run before it is uploaded. HTTP 200 proves nothing here:
 * a page built while the API was down is a valid page with no tide table, and indexing
 * hundreds of those would be worse than serving yesterday's site.
 */

const TIME = /\b\d{1,2}:\d{2}\s?[AP]M\b/gi;

/** The dated week table in a location page: present, current dates, tides filled in. */
export function checkWeekTable(html: string, spot: Spot, now: number): string[] {
  const start = html.indexOf('id="week-table-heading"');
  if (start < 0) return ["no dated tide table in the HTML"];
  const end = html.indexOf("</section>", start);
  const section = html.slice(start, end < 0 ? undefined : end);
  const problems: string[] = [];

  // Built today or yesterday (a deploy can straddle midnight); never older
  const heading = section.slice(0, section.indexOf("</h2>")).replace(/<[^>]+>/g, "");
  const today = todayIn(spot.timezone, now);
  const accepted = [today, addDays(today, -1)].map((d) => formatLocalDateLabel(d, "short"));
  if (!accepted.some((label) => heading.includes(`times, ${label} –`))) {
    problems.push(`table does not start on ${accepted.join(" or ")}: ${heading.trim()}`);
  }
  const bodyAt = section.indexOf("<tbody");
  const body = bodyAt < 0 ? "" : section.slice(bodyAt);
  const rows = (body.match(/<tr[\s>]/g) ?? []).length;
  if (rows < 7) problems.push(`${rows} dated rows, expected 7`);
  // Every day has sunrise and sunset, so a table with tides has more times than those alone
  const times = (body.match(TIME) ?? []).length;
  if (times < rows * 4) problems.push("tide times missing");
  if (section.includes("Demonstration data")) problems.push("built from demonstration data");
  return problems;
}

/** Staging builds are noindex everywhere; production only where a page is not indexable. */
export function checkIndexing(html: string, spot: Spot, production: boolean): string[] {
  const noindex = /<meta[^>]+name="robots"[^>]+content="[^"]*noindex/i.test(html);
  const mustHide = !production || !spot.indexable;
  if (!mustHide && noindex) return ["indexable page carries noindex"];
  if (mustHide && !noindex) return ["page that must not be indexed lacks noindex"];
  return [];
}

export function checkSitemap(xml: string, spots: readonly Spot[], pathOf: (s: Spot) => string): string[] {
  const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const problems: string[] = [];
  for (const url of urls) {
    if (url.includes("/place/") || url.includes("?")) problems.push(`sitemap lists a dynamic URL: ${url}`);
  }
  const listed = new Set(urls.map((u) => new URL(u).pathname));
  for (const spot of spots) {
    const path = pathOf(spot);
    if (spot.indexable && !listed.has(path)) problems.push(`sitemap is missing ${path}`);
    if (!spot.indexable && listed.has(path)) problems.push(`sitemap lists non-indexable ${path}`);
  }
  return problems;
}

export function checkRobots(text: string, production: boolean): string[] {
  if (!production) return /^\s*Disallow:\s*\/\s*$/m.test(text) ? [] : ["staging robots.txt must disallow everything"];
  const problems: string[] = [];
  if (/^\s*Disallow:\s*\/place\//m.test(text)) {
    problems.push("robots.txt disallows /place/, so crawlers could never see its noindex");
  }
  if (!/^\s*Sitemap:/m.test(text)) problems.push("robots.txt has no Sitemap line");
  return problems;
}

export function checkSearchIndex(payload: unknown, minimum: number): string[] {
  const p = payload as { v?: number; places?: unknown[][] } | null;
  if (!p || p.v !== 1 || !Array.isArray(p.places)) return ["places-search.json has an unexpected shape"];
  const problems: string[] = [];
  if (p.places.length < minimum) problems.push(`places-search.json has ${p.places.length} places, expected ${minimum}+`);
  if (new Set(p.places.map((r) => r[0])).size !== p.places.length) problems.push("places-search.json has duplicate ids");
  return problems;
}

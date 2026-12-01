import { describe, expect, it } from "vitest";

import { getSpot } from "@/lib/catalog";
import { formatLocalDateLabel } from "@/lib/format/time";

import { checkIndexing, checkRobots, checkSearchIndex, checkSitemap, checkWeekTable } from "./validate";

const spot = getSpot("rudee-inlet")!;
const NOW = Date.parse("2026-12-01T15:00:00Z");

const label = (d: string) => formatLocalDateLabel(d, "short");

function page(first: string, rows = 7, times = "5:01 AM 11:12 AM 7:02 PM 10:30 PM") {
  const tr = Array.from({ length: rows }, () => `<tr><td>${times}</td></tr>`).join("");
  return `<section><h2 id="week-table-heading">Rudee Inlet tide table and fishing times, ${label(first)} – ${label("2026-12-07")}</h2><table><thead><tr><th>Date</th></tr></thead><tbody>${tr}</tbody></table></section>`;
}

describe("dated tide table", () => {
  it("accepts a current table", () => {
    expect(checkWeekTable(page("2026-12-01"), spot, NOW)).toEqual([]);
  });

  it("accepts yesterday's, for a deploy that straddles midnight", () => {
    expect(checkWeekTable(page("2026-11-30"), spot, NOW)).toEqual([]);
  });

  it("rejects a stale table", () => {
    expect(checkWeekTable(page("2026-11-27"), spot, NOW)[0]).toMatch(/does not start/);
  });

  it("rejects a page built while the API was down", () => {
    expect(checkWeekTable("<main>Rudee Inlet</main>", spot, NOW)).toEqual(["no dated tide table in the HTML"]);
  });

  it("rejects a table with no tide times or rows missing", () => {
    expect(checkWeekTable(page("2026-12-01", 7, "—"), spot, NOW)).toContain("tide times missing");
    expect(checkWeekTable(page("2026-12-01", 4), spot, NOW)).toContain("4 dated rows, expected 7");
  });

  it("rejects demonstration data", () => {
    const html = page("2026-12-01").replace("</h2>", "</h2><span>Demonstration data, not real</span>");
    expect(checkWeekTable(html, spot, NOW)).toContain("built from demonstration data");
  });
});

describe("indexing", () => {
  const meta = (c: string) => `<meta name="robots" content="${c}"/>`;
  it("requires noindex exactly where a page is not indexable", () => {
    expect(checkIndexing(meta("index, follow"), spot, true)).toEqual([]);
    expect(checkIndexing(meta("noindex, follow"), spot, true)).toHaveLength(1);
    const hidden = { ...spot, indexable: false };
    expect(checkIndexing(meta("noindex"), hidden, true)).toEqual([]);
    expect(checkIndexing(meta("index"), hidden, true)).toHaveLength(1);
  });

  it("hides everything on a staging build", () => {
    expect(checkIndexing(meta("index"), spot, false)).toHaveLength(1);
    expect(checkIndexing(meta("noindex"), spot, false)).toEqual([]);
  });

  it("keeps dynamic places out of the sitemap, and crawlers able to reach them", () => {
    const xml = "<loc>https://fishingrpt.com/us/virginia/virginia-beach/rudee-inlet/</loc><loc>https://fishingrpt.com/place/?id=x</loc>";
    const problems = checkSitemap(xml, [spot], (s) => `/us/${s.stateSlug}/${s.citySlug}/${s.slug}/`);
    expect(problems).toEqual(["sitemap lists a dynamic URL: https://fishingrpt.com/place/?id=x"]);
    expect(checkRobots("User-Agent: *\nAllow: /\nDisallow: /place/\nSitemap: x", true)).toHaveLength(1);
    expect(checkRobots("User-Agent: *\nAllow: /\nDisallow: /api/\nSitemap: x", true)).toEqual([]);
    expect(checkRobots("User-Agent: *\nDisallow: /", false)).toEqual([]);
  });
});

describe("search index", () => {
  it("must be well formed, large and free of duplicates", () => {
    expect(checkSearchIndex({ v: 1, places: [["a"], ["b"]] }, 2)).toEqual([]);
    expect(checkSearchIndex({ v: 1, places: [["a"]] }, 2)).toHaveLength(1);
    expect(checkSearchIndex({ v: 1, places: [["a"], ["a"]] }, 1)).toEqual(["places-search.json has duplicate ids"]);
    expect(checkSearchIndex(null, 1)).toHaveLength(1);
  });
});

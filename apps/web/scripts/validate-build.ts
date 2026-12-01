/**
 * Fails the deploy when the static build in out/ is not fit to replace the live site.
 *
 *   bun run validate-build
 *
 * FORECAST_GATE_MIN (default 0.95): the share of indexable location pages that must carry a
 * current dated tide table. A provider outage during the daily rebuild then keeps yesterday's
 * site instead of replacing it with pages that have no tides. FORECAST_GATE=off skips only that
 * check, for a code-only deploy during an outage; the indexing checks always run.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { SPOTS, spotPath } from "@/lib/catalog";
import {
  checkIndexing,
  checkRobots,
  checkSearchIndex,
  checkSitemap,
  checkWeekTable,
} from "@/lib/build/validate";

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "out");
const production = process.env.NEXT_PUBLIC_SITE_ENV === "production";
const gateOn = process.env.FORECAST_GATE !== "off";
const minShare = Number(process.env.FORECAST_GATE_MIN ?? "0.95");
const now = Date.now();

const read = (rel: string) => (existsSync(path.join(OUT, rel)) ? readFileSync(path.join(OUT, rel), "utf8") : null);
const hard: string[] = [];
const soft: string[] = [];

for (const spot of SPOTS) {
  const html = read(`${spotPath(spot)}index.html`.replace(/^\//, ""));
  if (html === null) {
    hard.push(`${spot.id}: page was not built`);
    continue;
  }
  for (const p of checkIndexing(html, spot, production)) hard.push(`${spot.id}: ${p}`);
  if (production && spot.indexable) for (const p of checkWeekTable(html, spot, now)) soft.push(`${spot.id}: ${p}`);
}

const sitemap = read("sitemap.xml");
if (sitemap === null) hard.push("sitemap.xml was not built");
else hard.push(...checkSitemap(sitemap, SPOTS, spotPath));

const robots = read("robots.txt");
if (robots === null) hard.push("robots.txt was not built");
else hard.push(...checkRobots(robots, production));

const place = read("place/index.html");
if (place === null) hard.push("place/index.html was not built");
else if (!/noindex/i.test(place)) hard.push("/place/ must carry noindex");

const search = read("places-search.json");
if (search === null) hard.push("places-search.json was not built");
else hard.push(...checkSearchIndex(JSON.parse(search), 1000));

const indexable = production ? SPOTS.filter((s) => s.indexable) : [];
const failing = new Set(soft.map((s) => s.split(":")[0]));
const share = indexable.length ? 1 - failing.size / indexable.length : 1;
console.log(`${indexable.length - failing.size}/${indexable.length} indexable pages have a current tide table`);

for (const p of soft.slice(0, 20)) console.error(`  ${p}`);
for (const p of hard) console.error(`  ${p}`);

if (hard.length) {
  console.error(`\nBuild rejected: ${hard.length} structural problem(s). The live site is unchanged.`);
  process.exit(1);
}
if (gateOn && share < minShare) {
  console.error(
    `\nBuild rejected: ${(share * 100).toFixed(0)}% of indexable pages have a current tide table, ` +
      `${(minShare * 100).toFixed(0)}% required. The live site is unchanged.`,
  );
  process.exit(1);
}
if (!gateOn && failing.size) console.warn("FORECAST_GATE=off: continuing with incomplete forecasts");
console.log("Build accepted");

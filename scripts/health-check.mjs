#!/usr/bin/env node
// Production health check: is the site serving valid, current forecasts and correct indexing
// signals? An HTTP 200 is not enough. A provider outage returns 200s with stale data, and a
// bad build can serve a page with no tide table.
//
//   node scripts/health-check.mjs [https://fishingrpt.com]
//
// Run every 30 minutes by .github/workflows/prod-health.yml; a failure fails the workflow,
// which notifies the repository's watchers. Exits 1 with every problem found.

const HOUR = 3_600_000;

/** Canaries: curated places with a static page, plus searchable-only places served dynamically. */
export const CURATED = ["rudee-inlet", "key-west-harbor", "mission-bay"];
export const DYNAMIC = ["gnis-1462353"];
const PAGE = "/us/virginia/virginia-beach/rudee-inlet/";

export function checkTides(body, now) {
  if (!body || (body.status !== "available" && body.status !== "stale")) return [`tides: status ${body?.status}`];
  const problems = [];
  const age = now - Date.parse(body.meta.fetchedAt);
  if (age > 36 * HOUR) problems.push(`tides: data is ${Math.round(age / HOUR)}h old`);
  const { curve, events } = body.data;
  const start = Date.parse(curve.start);
  const end = start + (curve.heightsM.length - 1) * curve.intervalMinutes * 60_000;
  if (!(start <= now && now <= end)) problems.push("tides: the curve does not cover the present");
  if (!events.some((e) => Date.parse(e.time) > now && Date.parse(e.time) < now + 24 * HOUR)) {
    problems.push("tides: no high or low tide in the next 24 hours");
  }
  return problems;
}

export function checkWeather(body, now) {
  if (!body || (body.status !== "available" && body.status !== "stale")) return [`weather: status ${body?.status}`];
  const problems = [];
  const age = now - Date.parse(body.meta.fetchedAt);
  if (age > 6 * HOUR) problems.push(`weather: forecast is ${Math.round(age / HOUR)}h old`);
  if (!body.data.hourly.some((h) => Math.abs(Date.parse(h.time) - now) < 2 * HOUR)) {
    problems.push("weather: no hourly values near the present");
  }
  return problems;
}

/** The heading of the prerendered week table, e.g. "..., Tue, Dec 1 – Mon, Dec 7". */
export function checkStaticPage(html, now) {
  const start = html.indexOf('id="week-table-heading"');
  if (start < 0) return ["page: no dated tide table in the HTML"];
  const heading = html.slice(start, html.indexOf("</h2>", start)).replace(/<[^>]+>/g, "");
  // The page is rebuilt daily; accept the last two days in Eastern, the earliest US zone
  const label = (t) =>
    new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "America/New_York" }).format(t);
  const accepted = [now, now - 24 * HOUR].map(label);
  if (!accepted.some((l) => heading.includes(`times, ${l} –`))) {
    return [`page: tide table is not current (${heading.slice(heading.indexOf(">") + 1).trim()})`];
  }
  return [];
}

export function checkRobots(text) {
  const problems = [];
  if (/^\s*Disallow:\s*\/place\//m.test(text)) problems.push("robots.txt disallows /place/ (crawlers cannot see its noindex)");
  if (/^\s*Disallow:\s*\/\s*$/m.test(text)) problems.push("robots.txt disallows the whole site");
  if (!/^\s*Sitemap:/m.test(text)) problems.push("robots.txt has no Sitemap line");
  return problems;
}

export function checkSitemap(xml) {
  const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const problems = [];
  if (urls.length < 5) problems.push(`sitemap lists only ${urls.length} URLs`);
  if (!urls.some((u) => u.endsWith(PAGE))) problems.push("sitemap is missing a flagship page");
  const dynamic = urls.filter((u) => u.includes("/place/") || u.includes("?"));
  if (dynamic.length) problems.push(`sitemap lists dynamic URLs: ${dynamic[0]}`);
  return problems;
}

async function get(base, path, { json = false } = {}) {
  const response = await fetch(base + path, { headers: { Accept: json ? "application/json" : "*/*" } });
  return { status: response.status, body: json ? await response.json().catch(() => null) : await response.text() };
}

export async function run(base, now = Date.now()) {
  const problems = [];
  const note = (where, list) => list.forEach((p) => problems.push(`${where}: ${p}`));

  for (const id of [...CURATED, ...DYNAMIC]) {
    const tides = await get(base, `/api/v1/locations/${id}/tides`, { json: true });
    if (tides.status !== 200) note(id, [`tides: HTTP ${tides.status}`]);
    else note(id, checkTides(tides.body, now));
    const weather = await get(base, `/api/v1/locations/${id}/weather`, { json: true });
    if (weather.status !== 200) note(id, [`weather: HTTP ${weather.status}`]);
    else if (weather.body?.status !== "unavailable") note(id, checkWeather(weather.body, now));
  }

  const missing = await get(base, "/api/v1/locations/no-such-place-xyz/tides");
  if (missing.status !== 404) problems.push(`an unknown place returned HTTP ${missing.status}, not 404`);

  const page = await get(base, PAGE);
  if (page.status !== 200) problems.push(`${PAGE}: HTTP ${page.status}`);
  else note(PAGE, checkStaticPage(page.body, now));

  const place = await get(base, "/place/");
  if (place.status !== 200) problems.push(`/place/: HTTP ${place.status}`);
  else if (!/noindex/i.test(place.body)) problems.push("/place/ lost its noindex");

  const robots = await get(base, "/robots.txt");
  if (robots.status !== 200) problems.push(`/robots.txt: HTTP ${robots.status}`);
  else note("robots.txt", checkRobots(robots.body));

  const sitemap = await get(base, "/sitemap.xml");
  if (sitemap.status !== 200) problems.push(`/sitemap.xml: HTTP ${sitemap.status}`);
  else note("sitemap.xml", checkSitemap(sitemap.body));

  const search = await get(base, "/places-search.json", { json: true });
  if (search.status !== 200 || !Array.isArray(search.body?.places) || search.body.places.length < 1000) {
    problems.push("/places-search.json is missing or too small");
  }
  return problems;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const base = (process.argv[2] ?? "https://fishingrpt.com").replace(/\/+$/, "");
  run(base)
    .then((problems) => {
      if (problems.length === 0) return console.log(`OK: ${base} is serving valid, current data`);
      console.error(`${problems.length} problem(s) at ${base}:\n${problems.map((p) => `  - ${p}`).join("\n")}`);
      process.exit(1);
    })
    .catch((e) => {
      console.error(`Health check could not run: ${e}`);
      process.exit(1);
    });
}

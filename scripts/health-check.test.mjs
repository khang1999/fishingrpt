import assert from "node:assert/strict";
import { test } from "node:test";

import { checkRobots, checkSitemap, checkStaticPage, checkTides, checkWeather, run } from "./health-check.mjs";

const NOW = Date.parse("2026-12-01T15:00:00Z");
const iso = (ms) => new Date(ms).toISOString().replace(/\.\d+Z$/, "Z");
const H = 3_600_000;

const tides = (over = {}) => ({
  status: "available",
  meta: { fetchedAt: iso(NOW - H) },
  data: {
    curve: { start: iso(NOW - 24 * H), intervalMinutes: 60, heightsM: Array(200).fill(0.5) },
    events: [{ time: iso(NOW + 3 * H), type: "high", heightM: 1 }],
  },
  ...over,
});

test("current tides pass", () => assert.deepEqual(checkTides(tides(), NOW), []));
test("tides fetched two days ago fail", () => {
  assert.match(checkTides(tides({ meta: { fetchedAt: iso(NOW - 48 * H) } }), NOW)[0], /h old/);
});
test("a curve that ended before now fails", () => {
  const body = tides();
  body.data.curve.heightsM = Array(10).fill(0.5);
  assert.ok(checkTides(body, NOW).some((p) => /does not cover/.test(p)));
});
test("no upcoming tide fails", () => {
  const body = tides();
  body.data.events = [{ time: iso(NOW - 3 * H), type: "high", heightM: 1 }];
  assert.ok(checkTides(body, NOW).some((p) => /no high or low/.test(p)));
});
test("an error body fails", () => assert.match(checkTides({ status: "unavailable" }, NOW)[0], /status/));

test("weather needs hourly values near now and a fresh fetch", () => {
  const ok = { status: "available", meta: { fetchedAt: iso(NOW - H) }, data: { hourly: [{ time: iso(NOW) }] } };
  assert.deepEqual(checkWeather(ok, NOW), []);
  assert.equal(checkWeather({ ...ok, meta: { fetchedAt: iso(NOW - 9 * H) } }, NOW).length, 1);
  assert.equal(checkWeather({ ...ok, data: { hourly: [{ time: iso(NOW - 30 * H) }] } }, NOW).length, 1);
});

const heading = (text) => `<h2 id="week-table-heading">Rudee Inlet tide table and fishing times, ${text}</h2>`;
test("a current static table passes, a week-old one fails", () => {
  assert.deepEqual(checkStaticPage(heading("Tue, Dec 1 – Mon, Dec 7"), NOW), []);
  assert.deepEqual(checkStaticPage(heading("Mon, Nov 30 – Sun, Dec 6"), NOW), []);
  assert.equal(checkStaticPage(heading("Tue, Nov 24 – Mon, Nov 30"), NOW).length, 1);
  assert.equal(checkStaticPage("<main></main>", NOW).length, 1);
});

test("robots must not hide /place/ or the site, and must name the sitemap", () => {
  assert.deepEqual(checkRobots("User-Agent: *\nAllow: /\nDisallow: /api/\nSitemap: https://x/sitemap.xml"), []);
  assert.equal(checkRobots("User-Agent: *\nDisallow: /place/\nSitemap: x").length, 1);
  assert.ok(checkRobots("User-Agent: *\nDisallow: /").length >= 1);
});

test("the sitemap lists canonical pages only", () => {
  const urls = ["/", "/a/", "/b/", "/c/", "/us/virginia/virginia-beach/rudee-inlet/"].map((p) => `<loc>https://x${p}</loc>`);
  assert.deepEqual(checkSitemap(urls.join("")), []);
  assert.ok(checkSitemap(urls.join("") + "<loc>https://x/place/?id=1</loc>").some((p) => /dynamic/.test(p)));
});

test("run reports every failing check against a broken site", async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response("down", { status: 503 });
  try {
    const problems = await run("https://example.test", NOW);
    assert.ok(problems.length >= 8);
    assert.ok(problems.some((p) => /rudee-inlet/.test(p)));
  } finally {
    globalThis.fetch = realFetch;
  }
});

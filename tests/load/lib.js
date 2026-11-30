// Shared helpers for the k6 load tests. See README.md.
import http from "k6/http";
import { check } from "k6";
import { Counter, Rate, Trend } from "k6/metrics";

const strip = (url) => (url || "").replace(/\/+$/, "");

/** The site, e.g. https://d2q2lgy7z7kqaa.cloudfront.net. The API is served under /api. */
export const BASE_URL = strip(__ENV.BASE_URL);
/** The API as visitors use it. API_URL points a test at an API directly (a local backend, say). */
export const API = strip(__ENV.API_URL) || (BASE_URL ? `${BASE_URL}/api` : "");
if (!API) throw new Error("Set BASE_URL to the site (https://...) or API_URL to an API");

const catalog = JSON.parse(open("../../services/backend/src/fishingrpt/locations/catalog.json"));
export const SPOTS = catalog.spots.map((s) => s.id);
export const DATASETS = ["tides", "astronomy", "weather", "water"];
/** The few locations most visitors ask for; the cache-hit target applies to these. */
export const POPULAR = SPOTS.slice(0, Number(__ENV.POPULAR || 5));

export const cacheHit = new Rate("api_cache_hit");
export const cachedMs = new Trend("api_cached_ms", true);
export const uncachedMs = new Trend("api_uncached_ms", true);
export const edge = new Counter("api_edge_result");

export const pick = (list) => list[Math.floor(Math.random() * list.length)];

export function datasetUrl(spot, dataset) {
  return `${API}/v1/locations/${spot}/${dataset}`;
}

/** Records cache behaviour and latency for one dataset response. */
export function record(res, { expect = 200, bodyStatus } = {}) {
  const xcache = String(res.headers["X-Cache"] || "").toLowerCase();
  const hit = xcache.startsWith("hit") || xcache.startsWith("refreshhit");
  // Without CloudFront (a local backend) there is no cache header to classify by
  if (xcache) {
    cacheHit.add(hit);
    (hit ? cachedMs : uncachedMs).add(res.timings.duration);
    edge.add(1, { result: xcache.split(" ")[0] || "none" });
  } else {
    uncachedMs.add(res.timings.duration);
  }
  const checks = { [`status ${expect}`]: (r) => r.status === expect };
  if (bodyStatus) {
    checks[`body status ${bodyStatus}`] = (r) => {
      try {
        return r.json("status") === bodyStatus;
      } catch {
        return false;
      }
    };
  }
  check(res, checks);
}

export function getDataset(spot, dataset, options) {
  const res = http.get(datasetUrl(spot, dataset), {
    headers: { Accept: "application/json" },
    tags: { dataset },
    responseCallback: http.expectedStatuses(options?.expect || 200),
  });
  record(res, options);
  return res;
}

/** What one report page does when it opens: all four datasets for a location, in parallel. */
export function pageView(spot) {
  const responses = http.batch(
    DATASETS.map((dataset) => [
      "GET",
      datasetUrl(spot, dataset),
      null,
      {
        headers: { Accept: "application/json" },
        tags: { dataset },
        responseCallback: http.expectedStatuses(200),
      },
    ]),
  );
  responses.forEach((res) => record(res));
}

/** Requests every dataset of every location once, so a following run starts with a warm cache. */
export function warmUp(spots = SPOTS) {
  for (const spot of spots) {
    http.batch(DATASETS.map((d) => ["GET", datasetUrl(spot, d), null, { headers: { Accept: "application/json" } }]));
  }
}

/** The proposed acceptance targets. Cache hit rate applies to warm runs only. */
export function thresholds({ warm = false, uncachedP95 = 2000, cachedP95 = 200 } = {}) {
  const t = {
    http_req_failed: ["rate<0.001"],
    checks: ["rate>0.999"],
    api_cached_ms: [`p(95)<${cachedP95}`],
    api_uncached_ms: [`p(95)<${uncachedP95}`],
  };
  if (warm) t.api_cache_hit = ["rate>0.9"];
  return t;
}

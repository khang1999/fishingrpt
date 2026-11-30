// A search engine crawling the site: every page in the sitemap at a steady rate, with a
// crawler's user agent. Pages are static, so this checks the CDN path, not the API.
//   RATE=20 (pages per second)  DURATION=60s
import http from "k6/http";
import { check } from "k6";

import { BASE_URL } from "./lib.js";

if (!BASE_URL) throw new Error("Set BASE_URL to the site");

export const options = {
  scenarios: {
    crawl: {
      executor: "constant-arrival-rate",
      rate: Number(__ENV.RATE || 20),
      timeUnit: "1s",
      duration: __ENV.DURATION || "60s",
      preAllocatedVUs: 20,
      maxVUs: 100,
    },
  },
  thresholds: {
    http_req_failed: ["rate<0.001"],
    http_req_duration: ["p(95)<1000"],
    checks: ["rate>0.999"],
  },
};

const HEADERS = { "User-Agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" };

export function setup() {
  const sitemap = http.get(`${BASE_URL}/sitemap.xml`, { headers: HEADERS });
  if (sitemap.status !== 200) throw new Error(`sitemap.xml returned ${sitemap.status}`);
  // The sitemap lists canonical URLs; crawl the same paths on the host under test
  const paths = [...sitemap.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(/^https?:\/\/[^/]+/, ""));
  if (paths.length === 0) throw new Error("sitemap.xml lists no pages");
  http.get(`${BASE_URL}/robots.txt`, { headers: HEADERS });
  return { paths };
}

let n = 0;
export default function (data) {
  const path = data.paths[n++ % data.paths.length];
  const res = http.get(`${BASE_URL}${path}`, { headers: HEADERS, responseCallback: http.expectedStatuses(200) });
  check(res, { "page is HTML": (r) => String(r.headers["Content-Type"] || "").includes("text/html") });
}

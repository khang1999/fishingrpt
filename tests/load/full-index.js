// Visitors open places drawn from the whole searchable index, not just the curated pages. Most of
// these places have never been requested, so each first visit reaches Lambda and, for weather,
// does the one-off NWS grid lookup (cached for 30 days afterwards).
//   VUS=20  DURATION=60s
// The ids come from the search index the site ships (apps/web/public/places-search.json, built by
// `python -m fishingrpt.catalog build`). Places the matcher left without a tide station are
// skipped: their /tides answer is a 200 with status "unavailable", which is covered elsewhere.
import { sleep } from "k6";

import { pageView, pick, thresholds } from "./lib.js";

const index = JSON.parse(open("../../apps/web/public/places-search.json"));
// [id, name, type, state, lat, lon, tzIdx, validated, city]
const IDS = index.places.filter((p) => p[7]).map((p) => p[0]);

export const options = {
  scenarios: {
    spread: { executor: "constant-vus", vus: Number(__ENV.VUS || 20), duration: __ENV.DURATION || "60s" },
  },
  thresholds: thresholds(),
};

export default function () {
  pageView(pick(IDS));
  sleep(1 + Math.random() * 2);
}

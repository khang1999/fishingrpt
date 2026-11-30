// Concurrent visitors opening report pages.
//   VUS=10|50|100|500  DURATION=60s  WARM=1  ALL=1
// WARM=1 requests every dataset first, so the run measures a warm cache; without it the
// run is as cold as the cache currently is (see run.sh cold). ALL=1 spreads visitors over
// every location instead of the popular few.
import { sleep } from "k6";

import { pageView, pick, POPULAR, SPOTS, thresholds, warmUp } from "./lib.js";

const warm = __ENV.WARM === "1";

export const options = {
  scenarios: {
    visitors: {
      executor: "constant-vus",
      vus: Number(__ENV.VUS || 10),
      duration: __ENV.DURATION || "60s",
    },
  },
  thresholds: thresholds({ warm }),
};

export function setup() {
  if (warm) warmUp();
}

export default function () {
  pageView(pick(__ENV.ALL === "1" ? SPOTS : POPULAR));
  sleep(1 + Math.random() * 2); // time spent reading the page before the next one
}

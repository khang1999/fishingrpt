// Visitors spread over every location: backend scalability when the edge cannot help much.
//   VUS=50  DURATION=60s
// Run after run.sh cold for a worst case: every first request per location reaches Lambda.
import { sleep } from "k6";

import { pageView, pick, SPOTS, thresholds } from "./lib.js";

export const options = {
  scenarios: {
    spread: { executor: "constant-vus", vus: Number(__ENV.VUS || 50), duration: __ENV.DURATION || "60s" },
  },
  thresholds: thresholds(),
};

export default function () {
  pageView(pick(SPOTS));
  sleep(1 + Math.random() * 2);
}

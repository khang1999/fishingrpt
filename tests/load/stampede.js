// Cache stampede: a burst for one URL at the moment its cache entry is gone.
//   VUS=200  SPOT=rudee-inlet  DATASET=weather
// Run after run.sh cold. Every VU makes one request at the same instant. The pass condition
// is on the origin, not here: run.sh stampede compares Lambda invocations before and after,
// which should be a handful, not one per request.
import { getDataset } from "./lib.js";

export const options = {
  scenarios: {
    burst: {
      executor: "per-vu-iterations",
      vus: Number(__ENV.VUS || 200),
      iterations: 1,
      maxDuration: "60s",
    },
  },
  // Latency is not judged: requests that wait for the one origin fetch count as cache hits
  thresholds: { api_user_failed: ["rate<0.001"], checks: ["rate>0.999"] },
};

export default function () {
  getDataset(__ENV.SPOT || "rudee-inlet", __ENV.DATASET || "weather");
}

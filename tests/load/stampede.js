// Cache stampede: a burst for one URL at the moment its cache entry is gone.
//   VUS=200  SPOT=rudee-inlet  DATASET=weather
// Run after run.sh cold. Every VU makes one request at the same instant. The pass condition
// is on the origin, not here: run.sh stampede compares Lambda invocations before and after,
// which should be a handful, not one per request.
import { getDataset, thresholds } from "./lib.js";

export const options = {
  scenarios: {
    burst: {
      executor: "per-vu-iterations",
      vus: Number(__ENV.VUS || 200),
      iterations: 1,
      maxDuration: "60s",
    },
  },
  thresholds: thresholds(),
};

export default function () {
  getDataset(__ENV.SPOT || "rudee-inlet", __ENV.DATASET || "weather");
}

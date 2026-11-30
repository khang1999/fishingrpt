// The same location requested again and again: how well the edge cache absorbs repeats.
//   VUS=100  DURATION=60s  SPOT=rudee-inlet
import { sleep } from "k6";

import { pageView, thresholds, warmUp } from "./lib.js";

const spot = __ENV.SPOT || "rudee-inlet";

export const options = {
  scenarios: {
    repeat: { executor: "constant-vus", vus: Number(__ENV.VUS || 100), duration: __ENV.DURATION || "60s" },
  },
  thresholds: thresholds({ warm: true }),
};

export function setup() {
  warmUp([spot]);
}

export default function () {
  pageView(spot);
  sleep(0.5);
}

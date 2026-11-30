// A data provider (NOAA, NWS) is down. Run against a local backend whose provider calls fail
// (run.sh outage), because the deployed API cannot be made to lose its providers.
//   API_URL=http://localhost:8000  EXPECT=stale|fail  VUS=20  DURATION=30s
// EXPECT=stale: the cache holds expired data, so every response is a 200 marked "stale".
// EXPECT=fail:  nothing is cached, so every response is a prompt, clean 502 (never a hang or
//               a 500), and the healthy parts of the API still answer.
import http from "k6/http";
import { check, sleep } from "k6";

import { DATASETS, datasetUrl, pick, SPOTS } from "./lib.js";

const expect = __ENV.EXPECT || "stale";
export const options = {
  scenarios: {
    outage: { executor: "constant-vus", vus: Number(__ENV.VUS || 20), duration: __ENV.DURATION || "30s" },
  },
  thresholds: {
    // A failing provider must not make responses slow
    http_req_duration: ["p(95)<2000"],
    checks: ["rate>0.999"],
  },
};

export default function () {
  const spot = pick(SPOTS);
  const dataset = pick(DATASETS);
  const res = http.get(datasetUrl(spot, dataset), {
    headers: { Accept: "application/json" },
    // 502 is the expected answer here, so it is not counted as a failed request
    responseCallback: http.expectedStatuses(200, 502),
  });
  if (dataset === "astronomy") {
    // Calculated locally: unaffected by any provider
    check(res, { "astronomy still answers": (r) => r.status === 200 });
  } else if (expect === "stale") {
    check(res, {
      "answers 200": (r) => r.status === 200,
      "serves stale or unavailable data": (r) => ["stale", "unavailable"].includes(r.json("status")),
    });
  } else {
    check(res, {
      "refuses cleanly with 502 or says unavailable": (r) =>
        r.status === 502 || (r.status === 200 && r.json("status") === "unavailable"),
    });
  }
  sleep(0.2);
}

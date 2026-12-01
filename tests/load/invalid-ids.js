// Ids that are not in the catalog. The API must answer a prompt 404 and must not call a provider.
// The shapes below include the ones the CloudFront edge function lets through (a lower-case slug)
// and the ones it rejects at the edge, so run it against the API directly (API_URL) as well as
// through the site.
//   VUS=20  DURATION=30s
import http from "k6/http";
import { check } from "k6";

import { DATASETS, datasetUrl, pick } from "./lib.js";

export const options = {
  scenarios: { invalid: { executor: "constant-vus", vus: Number(__ENV.VUS || 20), duration: __ENV.DURATION || "30s" } },
  thresholds: { http_req_duration: ["p(95)<1000"], checks: ["rate>0.999"] },
};

const IDS = ["no-such-place", "gnis-0", "noaa-0000000", "rudee-inlet-2", "a".repeat(64), "NOAA-8639208", "../etc/passwd", "%00"];

export default function () {
  const res = http.get(datasetUrl(pick(IDS), pick(DATASETS)), {
    headers: { Accept: "application/json" },
    // Anything a client error is the right answer; a 5xx is a bug
    responseCallback: http.expectedStatuses({ min: 400, max: 499 }),
  });
  check(res, { "client error, not a server error": (r) => r.status >= 400 && r.status < 500 });
}

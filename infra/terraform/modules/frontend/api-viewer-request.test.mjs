// Run with: node --test infra/terraform/modules/frontend/api-viewer-request.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const source = readFileSync(new URL("./api-viewer-request.js", import.meta.url), "utf8");
const handler = new Function(`${source}\nreturn handler;`)();

const request = (uri) => ({ request: { uri, querystring: {}, headers: {} } });

test("strips the /api prefix from dataset and location paths", () => {
  assert.equal(handler(request("/api/v1/locations/rudee-inlet/tides")).uri, "/v1/locations/rudee-inlet/tides");
  assert.equal(handler(request("/api/v1/locations/rudee-inlet/astronomy")).uri, "/v1/locations/rudee-inlet/astronomy");
  assert.equal(handler(request("/api/v1/locations/rudee-inlet/weather")).uri, "/v1/locations/rudee-inlet/weather");
  assert.equal(handler(request("/api/v1/locations/rudee-inlet/water")).uri, "/v1/locations/rudee-inlet/water");
  assert.equal(handler(request("/api/v1/locations/rudee-inlet")).uri, "/v1/locations/rudee-inlet");
});

test("answers other paths at the edge without reaching the API", () => {
  for (const uri of [
    "/api/",
    "/api/health",
    "/api/docs",
    "/api/openapi.json",
    "/api/v1/locations/",
    "/api/v1/locations/rudee-inlet/",
    "/api/v1/locations/rudee-inlet/secrets",
    "/api/v1/locations/Rudee_Inlet/tides",
    "/api/v1/locations/../health",
    "/api/v1/locations/rudee-inlet/tides/extra",
    "/apix/v1/locations/rudee-inlet/tides",
  ]) {
    const response = handler(request(uri));
    assert.equal(response.statusCode, 404, uri);
    assert.equal(response.uri, undefined, uri);
  }
});

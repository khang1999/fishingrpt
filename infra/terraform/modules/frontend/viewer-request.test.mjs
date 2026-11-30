// Run with: node --test infra/terraform/modules/frontend/viewer-request.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const source = readFileSync(new URL("./viewer-request.js", import.meta.url), "utf8");
const handler = new Function(`${source}\nreturn handler;`)();

const request = (uri, querystring = {}) => ({ request: { uri, querystring, headers: {} } });

test("serves a directory's index.html", () => {
  assert.equal(handler(request("/")).uri, "/index.html");
  assert.equal(handler(request("/us/virginia/virginia-beach/rudee-inlet/")).uri, "/us/virginia/virginia-beach/rudee-inlet/index.html");
});

test("passes files through unchanged", () => {
  assert.equal(handler(request("/_next/static/chunks/main-abc123.js")).uri, "/_next/static/chunks/main-abc123.js");
  assert.equal(handler(request("/sitemap.xml")).uri, "/sitemap.xml");
  assert.equal(handler(request("/404.html")).uri, "/404.html");
});

test("redirects paths without a trailing slash, keeping the query string", () => {
  const response = handler(request("/data-sources"));
  assert.equal(response.statusCode, 301);
  assert.equal(response.headers.location.value, "/data-sources/");

  const withQuery = handler(
    request("/explore", { q: { value: "rudee" }, tag: { value: "a", multiValue: [{ value: "a" }, { value: "b" }] }, flag: { value: "" } }),
  );
  assert.equal(withQuery.headers.location.value, "/explore/?q=rudee&tag=a&tag=b&flag");
});

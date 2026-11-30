import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { BACKEND_CATALOG_PATH, backendCatalog } from "./export";

describe("backend catalog", () => {
  it("matches the frontend catalog; run `bun scripts/export-catalog.ts` after catalog changes", () => {
    const committed = JSON.parse(readFileSync(resolve(__dirname, "../../../..", BACKEND_CATALOG_PATH), "utf8"));
    expect(committed).toEqual(backendCatalog());
  });
});

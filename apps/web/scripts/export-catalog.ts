/**
 * Writes the backend's copy of the location catalog from the frontend source of truth.
 * Run after changing lib/catalog: bun scripts/export-catalog.ts
 */
import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { BACKEND_CATALOG_PATH, backendCatalog } from "@/lib/catalog/export";

const target = resolve(dirname(fileURLToPath(import.meta.url)), "../../..", BACKEND_CATALOG_PATH);
writeFileSync(target, `${JSON.stringify(backendCatalog(), null, 2)}\n`);
console.log(`Wrote ${target}`);

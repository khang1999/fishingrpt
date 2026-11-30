/**
 * Generates the deterministic demonstration dataset: fixtures/<spot-id>.json
 * for every fishing spot in the catalog.
 *
 *   bun run fixtures
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { SPOTS } from "@/lib/catalog";

import { buildFixture } from "./fixtures/build";

const OUT_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "fixtures");

mkdirSync(OUT_DIR, { recursive: true });

for (const spot of SPOTS) {
  const fixture = buildFixture(spot);
  writeFileSync(path.join(OUT_DIR, `${spot.id}.json`), JSON.stringify(fixture) + "\n");
  console.log(
    `${spot.id}: ${fixture.tides.data.events.length} tide events, ${fixture.astronomy.data.solunar.length} solunar periods`,
  );
}

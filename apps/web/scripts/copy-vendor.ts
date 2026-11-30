/**
 * Copies the MapLibre worker into public/vendor. The library locates its worker
 * relative to its own module URL, which bundling breaks, so the map points
 * MapLibre at this copy with setWorkerUrl.
 */
import { copyFileSync, mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const pkgPath = require.resolve("maplibre-gl/package.json");
const { version } = JSON.parse(readFileSync(pkgPath, "utf8")) as { version: string };
const outDir = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "vendor");

mkdirSync(outDir, { recursive: true });
copyFileSync(
  join(dirname(pkgPath), "dist", "maplibre-gl-worker.mjs"),
  join(outDir, `maplibre-gl-worker-${version}.mjs`),
);
console.log(`Copied MapLibre ${version} worker to public/vendor`);

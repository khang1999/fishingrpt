/**
 * Renders the PNG brand images into public/generated (git-ignored): the Apple touch icon
 * now, social preview images later. Run before next build: bun scripts/generate-images.tsx
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { ImageResponse } from "next/og";
import type { ReactElement } from "react";

import { MARK_BASELINE, MARK_DOT, MARK_PATH } from "@/components/brand/Wordmark";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "generated");
const TIDE = "#2b6a93";

async function render(file: string, element: ReactElement, width: number, height: number) {
  const response = new ImageResponse(element, { width, height });
  const path = join(OUT, file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, Buffer.from(await response.arrayBuffer()));
}

function Mark({ size, color, background }: { size: number; color: string; background: string }) {
  return (
    <svg viewBox="-4 -4 32 32" width={size} height={size} fill="none">
      <path d={MARK_PATH} stroke={color} strokeWidth={2.4} strokeLinecap="round" />
      <circle {...MARK_DOT} fill={background} stroke={color} strokeWidth={1.8} />
      <path d={MARK_BASELINE} stroke={color} strokeOpacity={0.45} strokeWidth={1.6} strokeLinecap="round" />
    </svg>
  );
}

await render(
  "apple-touch-icon.png",
  <div style={{ width: "100%", height: "100%", display: "flex", background: TIDE }}>
    <Mark size={180} color="#ffffff" background={TIDE} />
  </div>,
  180,
  180,
);

console.log(`Wrote images to ${OUT}`);

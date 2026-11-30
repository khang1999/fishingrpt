/**
 * Renders the PNG brand images into public/generated (git-ignored): the Apple touch icon,
 * the logo for structured data, and a social preview image per location.
 * Run before next build: bun scripts/generate-images.tsx
 *
 * Images are PNG files rather than Next image routes because the static export would emit
 * routes without a file extension, which CloudFront redirects as if they were pages.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { ImageResponse } from "next/og";
import type { ReactElement } from "react";

import { MARK_BASELINE, MARK_DOT, MARK_PATH } from "@/components/brand/Wordmark";
import { SPOTS, SPOT_TYPE_LABELS } from "@/lib/catalog";
import { OG_SIZE } from "@/lib/seo/og";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "generated");
const TIDE = "#2b6a93";
const INK = "#191b1d";
const INK_SECONDARY = "#4f5459";
const SURFACE = "#ffffff";

const fontFile = (weight: 400 | 600 | 700) =>
  readFileSync(
    createRequire(import.meta.url).resolve(`@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-${weight}-normal.woff`),
  );
const FONTS = ([400, 600, 700] as const).map((weight) => ({
  name: "IBM Plex Sans",
  data: fontFile(weight),
  weight,
  style: "normal" as const,
}));

async function render(file: string, element: ReactElement, width: number, height: number) {
  const response = new ImageResponse(element, { width, height, fonts: FONTS });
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

/** Two tide cycles across the bottom of a social image, as a closed area and its top line. */
function tideCurve(width: number, top: number, amplitude: number) {
  const points = Array.from({ length: 121 }, (_, i) => {
    const x = (i / 120) * width;
    const y = top + amplitude * (1 - Math.cos(((i / 120) * 4 + 0.35) * Math.PI)) * 0.5;
    return `${x.toFixed(1)} ${y.toFixed(1)}`;
  });
  const line = `M${points.join(" L")}`;
  return { line, area: `${line} L${width} ${OG_SIZE.height} L0 ${OG_SIZE.height} Z` };
}

function SocialImage({ title, subtitle }: { title: string; subtitle: string }) {
  const { width, height } = OG_SIZE;
  const curve = tideCurve(width, 404, 96);
  return (
    <div
      style={{
        width,
        height,
        display: "flex",
        flexDirection: "column",
        background: SURFACE,
        position: "relative",
        fontFamily: "IBM Plex Sans",
      }}
    >
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{ position: "absolute", inset: 0 }}>
        <path d={curve.area} fill={TIDE} fillOpacity={0.08} />
        <path d={curve.line} stroke={TIDE} strokeWidth={6} fill="none" strokeLinecap="round" />
      </svg>
      <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "56px 72px 0" }}>
        <Mark size={52} color={TIDE} background={SURFACE} />
        <span style={{ fontSize: 30, fontWeight: 600, color: INK, letterSpacing: -0.5 }}>Fishing Report</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", padding: "64px 72px 0" }}>
        <span
          style={{
            fontSize: title.length > 26 ? 64 : 76,
            fontWeight: 700,
            color: INK,
            letterSpacing: -2,
            lineHeight: 1.05,
          }}
        >
          {title}
        </span>
        <span style={{ marginTop: 20, fontSize: 32, color: INK_SECONDARY }}>{subtitle}</span>
      </div>
      <div
        style={{
          position: "absolute",
          left: 72,
          right: 72,
          bottom: 40,
          display: "flex",
          justifyContent: "space-between",
          fontSize: 24,
          color: INK_SECONDARY,
        }}
      >
        <span>Tides · Fishing times · Wind · Weather</span>
        <span>fishingrpt.com</span>
      </div>
    </div>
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

await render(
  "logo.png",
  <div style={{ width: "100%", height: "100%", display: "flex", background: TIDE }}>
    <Mark size={512} color="#ffffff" background={TIDE} />
  </div>,
  512,
  512,
);

await render(
  "og/default.png",
  <SocialImage title="Tides & fishing times" subtitle="Forecasts for coastal fishing locations" />,
  OG_SIZE.width,
  OG_SIZE.height,
);

for (const spot of SPOTS) {
  await render(
    `og/${spot.id}.png`,
    <SocialImage title={spot.name} subtitle={`${SPOT_TYPE_LABELS[spot.type]} · ${spot.cityName}, ${spot.stateName}`} />,
    OG_SIZE.width,
    OG_SIZE.height,
  );
}

console.log(`Wrote images to ${OUT}`);

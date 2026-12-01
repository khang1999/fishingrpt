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

import { LOGO_BOX, LOGO_COLORS, MARK_BOUNDS, MARK_LAYERS, TEXT_LAYERS, type LogoLayer } from "@/components/brand/logo-paths";
import { SPOTS, SPOT_TYPE_LABELS } from "@/lib/catalog";
import { OG_SIZE } from "@/lib/seo/og";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "generated");
const BRAND = "#043155";
const TIDE = "#2b6a93";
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

const LAYERS = Object.keys(LOGO_COLORS) as LogoLayer[];

/** Full logo, mark and lettering, drawn from the same shapes as the site header. */
function Logo({ height }: { height: number }) {
  const [x, y, w, h] = LOGO_BOX;
  return (
    <svg viewBox={`${x} ${y} ${w} ${h}`} width={(height * w) / h} height={height}>
      {LAYERS.map((layer) => (
        <path key={`m${layer}`} d={MARK_LAYERS[layer]} fill={LOGO_COLORS[layer]} />
      ))}
      {LAYERS.map((layer) => (TEXT_LAYERS[layer] ? <path key={`t${layer}`} d={TEXT_LAYERS[layer]} fill={LOGO_COLORS[layer]} /> : null))}
    </svg>
  );
}

// The icon crops to the fish and two waves (the crescent is dropped) and reverses the colors
const ICON_COLORS = { navy: "#e6f2f2", teal: "#21b0b6", dteal: "#7ab7b5" } as const;
const FISH_TOP = 215;

/** App icon: the fish on a navy tile. `art` is the artwork's width as a share of the tile. */
function Icon({ size, art = 0.8, rounded = false }: { size: number; art?: number; rounded?: boolean }) {
  const [left, right, , bottom] = MARK_BOUNDS;
  const width = right - left;
  const height = bottom - FISH_TOP;
  const scale = (100 * art) / width;
  const tx = (100 - width * scale) / 2 - left * scale;
  const ty = (100 - height * scale) / 2 - FISH_TOP * scale;
  return (
    <svg viewBox="0 0 100 100" width={size} height={size}>
      <rect width={100} height={100} rx={rounded ? 22 : 0} fill={BRAND} />
      <g transform={`translate(${tx} ${ty}) scale(${scale})`}>
        {(Object.keys(ICON_COLORS) as (keyof typeof ICON_COLORS)[]).map((layer) => (
          <path key={layer} d={MARK_LAYERS[layer]} fill={ICON_COLORS[layer]} />
        ))}
      </g>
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
      <div style={{ display: "flex", alignItems: "center", padding: "48px 72px 0" }}>
        <Logo height={92} />
      </div>
      <div style={{ display: "flex", flexDirection: "column", padding: "64px 72px 0" }}>
        <span
          style={{
            fontSize: title.length > 26 ? 64 : 76,
            fontWeight: 700,
            color: BRAND,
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

// iOS and Android round or mask icons themselves, so these are full-bleed squares
await render("apple-touch-icon.png", <Icon size={180} />, 180, 180);
await render("logo.png", <Icon size={512} />, 512, 512);
await render("icon-192.png", <Icon size={192} />, 192, 192);
await render("icon-512.png", <Icon size={512} />, 512, 512);
// Maskable: the artwork stays inside the central 80% circle that any mask keeps
await render("icon-maskable-512.png", <Icon size={512} art={0.58} />, 512, 512);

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

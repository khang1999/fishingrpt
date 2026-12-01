import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/** Reads the color tokens straight from globals.css, so the check cannot drift from the palette. */
const css = readFileSync(join(__dirname, "../../app/globals.css"), "utf8");

function tokens(selector: RegExp): Record<string, string> {
  const block = css.match(selector)?.[1] ?? "";
  return Object.fromEntries([...block.matchAll(/--([a-z-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)].map((m) => [m[1], m[2]]));
}

const THEMES = {
  light: tokens(/:root,\s*\[data-theme="light"\]\s*\{([\s\S]*?)\n\}/),
  dark: tokens(/\[data-theme="dark"\]\s*\{([\s\S]*?)\n\}/),
};

function luminance(hex: string): number {
  const channel = (i: number) => {
    const c = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe.each(Object.entries(THEMES))("%s theme colors", (_, t) => {
  const surfaces = ["surface", "surface-muted", "surface-sunken"];

  it("defines every token used below", () => {
    for (const name of [...surfaces, "ink", "ink-secondary", "ink-muted", "accent", "accent-soft", "brand", "tide", "warning"]) {
      expect(t[name], name).toBeDefined();
    }
  });

  it.each(["ink", "ink-secondary", "ink-muted"])("%s text reads on every surface (4.5:1)", (ink) => {
    for (const surface of surfaces) expect(contrast(t[ink], t[surface]), `${ink} on ${surface}`).toBeGreaterThanOrEqual(4.5);
  });

  it("accent text reads on surfaces and on its soft tint (4.5:1)", () => {
    for (const bg of [...surfaces, "accent-soft"]) expect(contrast(t.accent, t[bg]), `accent on ${bg}`).toBeGreaterThanOrEqual(4.5);
  });

  it("brand text reads on the surface (4.5:1)", () => {
    expect(contrast(t.brand, t.surface)).toBeGreaterThanOrEqual(4.5);
  });

  it("data colors and the focus ring are visible graphics (3:1)", () => {
    for (const name of ["tide", "accent", "focus", "warning"]) {
      expect(contrast(t[name], t.surface), name).toBeGreaterThanOrEqual(3);
    }
  });

  it("text on the accent (map clusters, the chart marker) reads (4.5:1)", () => {
    expect(contrast(t.surface, t.accent)).toBeGreaterThanOrEqual(4.5);
  });

  it("the logo layers show on the surface (3:1)", () => {
    for (const layer of ["logo-navy", "logo-teal", "logo-dteal"]) {
      expect(contrast(t[layer], t.surface), layer).toBeGreaterThanOrEqual(3);
    }
  });
});

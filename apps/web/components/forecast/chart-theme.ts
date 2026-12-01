export interface ChartColors {
  surface: string;
  ink: string;
  inkSecondary: string;
  inkMuted: string;
  rule: string;
  ruleStrong: string;
  tide: string;
  tideFill: string;
  solunarMajor: string;
  solunarMinor: string;
  wind: string;
  accent: string;
}

/** Charts read the same CSS tokens as the rest of the interface. */
export function readChartColors(): ChartColors {
  const style = getComputedStyle(document.documentElement);
  const v = (name: string) => style.getPropertyValue(name).trim();
  return {
    surface: v("--surface"),
    ink: v("--ink"),
    inkSecondary: v("--ink-secondary"),
    inkMuted: v("--ink-muted"),
    rule: v("--rule"),
    ruleStrong: v("--rule-strong"),
    tide: v("--tide"),
    tideFill: v("--tide-fill"),
    solunarMajor: v("--solunar-major"),
    solunarMinor: v("--solunar-minor"),
    wind: v("--wind"),
    accent: v("--accent"),
  };
}

function luminance(hex: string): number {
  const h = hex.replace("#", "");
  const full =
    h.length === 3
      ? h
          .split("")
          .map((c) => c + c)
          .join("")
      : h;
  const channel = (i: number) => {
    const c = parseInt(full.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
}

/** Whichever of two text colors has more contrast against the fill. */
export function readableOn(fill: string, a: string, b: string): string {
  const lf = luminance(fill);
  const ratio = (c: string) => {
    const lc = luminance(c);
    return (Math.max(lf, lc) + 0.05) / (Math.min(lf, lc) + 0.05);
  };
  return ratio(a) >= ratio(b) ? a : b;
}

/**
 * Shading for night and twilight. Darkens in both themes: ink-tinted on a light
 * surface, black on a dark one, where tinting with light ink would read as day.
 */
export function nightShade(c: ChartColors, strength: "night" | "twilight"): string {
  const dark = luminance(c.surface) < 0.2;
  const alpha = strength === "night" ? (dark ? 0.3 : 0.06) : dark ? 0.15 : 0.03;
  return withAlpha(dark ? "#000000" : c.ink, alpha);
}

/** Hex color with alpha, for translucent window and night shading. */
export function withAlpha(hex: string, alpha: number): string {
  const h = hex.replace("#", "");
  const full =
    h.length === 3
      ? h
          .split("")
          .map((c) => c + c)
          .join("")
      : h;
  const n = parseInt(full, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/** Opaque color for `fg` at `alpha` over `bg`, for choosing readable text on translucent fills. */
export function mixOver(fg: string, bg: string, alpha: number): string {
  const rgb = (hex: string) => {
    const h = hex.replace("#", "");
    const full =
      h.length === 3
        ? h
            .split("")
            .map((c) => c + c)
            .join("")
        : h;
    const n = parseInt(full, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const a = rgb(fg);
  const b = rgb(bg);
  const out = a.map((v, i) => Math.round(v * alpha + b[i] * (1 - alpha)));
  return `#${out.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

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
 * Fills for the thin daylight strip. Day is the lightest and night the darkest in both themes: on a light
 * surface the strip darkens with ink, on a dark one it brightens toward the muted ink.
 */
export function daylightFills(c: ChartColors): { day: string; twilight: string; night: string } {
  const dark = luminance(c.surface) < 0.2;
  return dark
    ? { day: withAlpha(c.inkMuted, 0.6), twilight: withAlpha(c.inkMuted, 0.3), night: withAlpha(c.inkMuted, 0.08) }
    : { day: withAlpha(c.ink, 0.06), twilight: withAlpha(c.ink, 0.16), night: withAlpha(c.ink, 0.36) };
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

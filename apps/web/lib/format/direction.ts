const POINTS = [
  "N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE",
  "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW",
] as const;

export type CompassPoint = (typeof POINTS)[number];

export function normalizeDegrees(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

/** 16-point compass label for a direction in degrees clockwise from north. */
export function compassPoint(deg: number): CompassPoint {
  return POINTS[Math.round(normalizeDegrees(deg) / 22.5) % 16];
}

/**
 * Circular mean of directions, optionally weighted (e.g. by wind speed),
 * so 350° and 10° average to 0° rather than 180°.
 */
export function meanDirection(degs: readonly number[], weights?: readonly number[]): number {
  let x = 0;
  let y = 0;
  degs.forEach((deg, i) => {
    const w = weights?.[i] ?? 1;
    const rad = (deg * Math.PI) / 180;
    x += Math.sin(rad) * w;
    y += Math.cos(rad) * w;
  });
  return normalizeDegrees((Math.atan2(x, y) * 180) / Math.PI);
}

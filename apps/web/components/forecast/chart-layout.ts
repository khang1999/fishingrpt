/**
 * Vertical layout of the integrated forecast, in px. ECharts grids and the HTML
 * overlay rows both read these so lanes and labels stay aligned.
 */
export const GUTTER_RIGHT = 12;

/** Lane labels need less room on phones, where every px of plot counts. */
export function gutterLeft(width: number): number {
  return width < 560 ? 52 : 76;
}

export const LANES = {
  tide: { top: 30, height: 196 },
  /** Time-axis labels sit directly below the tide chart. */
  axis: { top: 232, height: 18 },
  periods: { top: 258, height: 28 },
  wind: { top: 298, height: 54 },
  weather: { top: 364, height: 54 },
} as const;

export const CHART_HEIGHT = 426;

/** Hourly rows show every nth hour so each cell keeps at least this many px. */
export const MIN_HOUR_WIDTH = 34;

export function hourStep(hourWidth: number): number {
  return [1, 2, 3, 4].find((s) => hourWidth * s >= MIN_HOUR_WIDTH) ?? 6;
}

export function plotWidth(width: number): number {
  return Math.max(0, width - gutterLeft(width) - GUTTER_RIGHT);
}

export function timeToX(t: number, start: number, end: number, width: number): number {
  return gutterLeft(width) + ((t - start) / (end - start)) * plotWidth(width);
}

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
  tide: { top: 32, height: 232 },
  /** Time-axis labels sit directly below the tide chart. */
  axis: { top: 270, height: 18 },
  periods: { top: 296, height: 28 },
  /** Hourly fishing activity as clusters of fish, directly under the solunar periods that feed it. */
  activity: { top: 332, height: 34 },
  wind: { top: 378, height: 54 },
  weather: { top: 444, height: 54 },
} as const;

export const CHART_HEIGHT = 506;

/** Space under the chart for the pinned-hour readout, reserved so pinning never shifts the page. */
export const READOUT_HEIGHT = 30;

/** Bottom of the last lane, where full-height markers end. */
export const LANES_BOTTOM = LANES.weather.top + LANES.weather.height;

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

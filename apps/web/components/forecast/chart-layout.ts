/**
 * Vertical layout of the integrated forecast, in px. ECharts grids and the HTML
 * overlay rows both read these so lanes and labels stay aligned.
 */
export const GUTTER_LEFT = 76;
export const GUTTER_RIGHT = 12;

export const LANES = {
  tide: { top: 30, height: 196 },
  /** Time-axis labels sit directly below the tide chart. */
  axis: { top: 232, height: 18 },
  periods: { top: 258, height: 28 },
  wind: { top: 298, height: 54 },
  weather: { top: 364, height: 54 },
} as const;

export const CHART_HEIGHT = 426;

/** Below this many px per hour, hourly rows show every second hour. */
export const MIN_HOUR_WIDTH = 34;

export function timeToX(t: number, start: number, end: number, width: number): number {
  const plot = width - GUTTER_LEFT - GUTTER_RIGHT;
  return GUTTER_LEFT + ((t - start) / (end - start)) * plot;
}

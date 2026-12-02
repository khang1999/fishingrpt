/**
 * Vertical layout of the integrated forecast, in px. ECharts grids and the HTML
 * overlay rows both read these so lanes and labels stay aligned.
 */
export const GUTTER_RIGHT = 12;

/** Lane labels need less room on phones, where every px of plot counts. */
export function gutterLeft(width: number): number {
  return width < 560 ? 52 : 76;
}

export interface Lane {
  top: number;
  height: number;
}

export interface Lanes {
  tide: Lane;
  axis: Lane;
  /** A thin strip of day, twilight and night under the time axis. */
  daylight: Lane;
  periods: Lane;
  activity: Lane;
  wind: Lane;
  weather: Lane;
}

/** The layout of a wide chart. */
export const LANES: Lanes = {
  tide: { top: 32, height: 232 },
  /** Time-axis labels sit directly below the tide chart. */
  axis: { top: 270, height: 18 },
  daylight: { top: 292, height: 7 },
  periods: { top: 307, height: 28 },
  /** Favorable fishing windows, directly under the solunar periods that feed them. */
  activity: { top: 343, height: 32 },
  wind: { top: 387, height: 54 },
  weather: { top: 453, height: 54 },
};

/** A phone's tide lane is shorter so the curve and the tracks under it fit above the fold. */
const COMPACT_LANES: Lanes = {
  tide: { top: 28, height: 188 },
  axis: { top: 222, height: 18 },
  daylight: { top: 243, height: 6 },
  periods: { top: 256, height: 26 },
  activity: { top: 290, height: 28 },
  wind: { top: 328, height: 54 },
  weather: { top: 390, height: 54 },
};

/** Below this chart width the compact layout applies. */
export const COMPACT_WIDTH = 560;

/** Width 0, before the chart has been measured, gets the wide layout. */
export function lanesFor(width: number): Lanes {
  return width > 0 && width < COMPACT_WIDTH ? COMPACT_LANES : LANES;
}

/** Bottom of the last lane, where full-height markers end. */
export function lanesBottom(lanes: Lanes): number {
  return lanes.weather.top + lanes.weather.height;
}

export function chartHeightFor(width: number): number {
  return lanesBottom(lanesFor(width)) + 8;
}

export const CHART_HEIGHT = chartHeightFor(1000);
/** Height of the compact chart, for placeholders that reserve its space. */
export const COMPACT_CHART_HEIGHT = chartHeightFor(1);

/** Space under the chart for the pinned-hour readout, reserved so pinning never shifts the page. */
export const READOUT_HEIGHT = 30;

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

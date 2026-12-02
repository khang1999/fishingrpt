/** Room a label needs above a high and below a low, in px. The top margin above the plot takes some of the high's. */
export const LABEL_ABOVE_PX = 22;
export const LABEL_BELOW_PX = 36;

const STEPS = [0.25, 0.5, 1, 2, 5, 10, 20];
/** The most gridline intervals a tide lane carries before it gets busy. */
const MAX_INTERVALS = 5;

export interface TideAxis {
  min: number;
  max: number;
  /** Distance between gridlines, so bounds and ticks always coincide. */
  step: number;
}

/**
 * Bounds for the tide-height axis from the curve itself. The padding is what the time and height labels
 * above highs and below lows need, worked out in px so a taller lane does not buy a taller range, then
 * rounded out to the gridline step so every tick falls on a round number. Negative heights are kept.
 */
export function tideAxis(opts: {
  /** Lowest and highest height drawn, in the display unit. */
  low: number;
  high: number;
  /** Height of the tide lane in px. */
  plotHeight: number;
  /** Narrowest span to show, in the display unit, so a nearly flat day does not look dramatic. */
  minSpan: number;
}): TideAxis {
  const span = Math.max(opts.high - opts.low, opts.minSpan);
  // A flat day is centered in the lane rather than sitting at its bottom
  const mid = (opts.high + opts.low) / 2;
  const low = Math.min(opts.low, mid - span / 2);
  const high = Math.max(opts.high, mid + span / 2);
  const usable = Math.max(opts.plotHeight - LABEL_ABOVE_PX - LABEL_BELOW_PX, 40);
  const perPx = (high - low) / usable;
  const wantMin = low - LABEL_BELOW_PX * perPx;
  const wantMax = high + LABEL_ABOVE_PX * perPx;
  const step = STEPS.find((s) => Math.ceil(wantMax / s) - Math.floor(wantMin / s) <= MAX_INTERVALS) ?? STEPS[STEPS.length - 1];
  return { min: Math.floor(wantMin / step) * step, max: Math.ceil(wantMax / step) * step, step };
}

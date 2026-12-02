/** An original fish silhouette in a 24 x 12 box, facing right: forked tail, dorsal fin, eye cut out. */
export const FISH_PATH =
  "M0.6 1.4 L6.4 5.2 C8.6 2.6 12.6 1.4 16 2.2 L17.1 0.6 C17.5 0.5 17.9 0.7 18 1.1 L18.2 2.6 " +
  "C20.8 3.4 22.5 4.8 23.6 6 C22.5 7.2 20.8 8.6 18.2 9.4 C14.6 10.6 9.4 10.2 6.4 6.8 L0.6 10.6 " +
  "C1.6 9 2 7.5 2 6 C2 4.5 1.6 3 0.6 1.4 Z M19.6 4.6 a0.85 0.85 0 1 0 0.01 0 Z";

/** The silhouette is twice as wide as it is tall. */
export const FISH_ASPECT = 2;

export interface FishBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Narrowest fish drawn in a row. A segment too narrow for this many fish shows none rather than crowding them. */
export const MIN_ROW_FISH_WIDTH = 8;
const ROW_FISH_MAX_WIDTH = 18;
const ROW_GAP = 2.5;
const ROW_PAD = 4;

/**
 * Where to draw `count` fish (1 to 4) in one row inside a segment of the fishing-windows lane, as boxes
 * relative to the segment's top-left corner. They never wrap and never leave the segment: the fish shrink
 * to fit, and below a minimum size the row is left out (an empty list) so the highlighted interval stands
 * alone and the rating is read from the readout instead.
 */
export function fishRow(count: number, segmentWidth: number, laneHeight: number): FishBox[] {
  const n = Math.max(0, Math.min(4, Math.round(count)));
  if (n === 0) return [];
  const w = Math.min(ROW_FISH_MAX_WIDTH, (segmentWidth - 2 * ROW_PAD - (n - 1) * ROW_GAP) / n, (laneHeight - 8) * FISH_ASPECT);
  if (!(w >= MIN_ROW_FISH_WIDTH)) return [];
  const h = w / FISH_ASPECT;
  const left = (segmentWidth - (n * w + (n - 1) * ROW_GAP)) / 2;
  return Array.from({ length: n }, (_, i) => ({ x: left + i * (w + ROW_GAP), y: (laneHeight - h) / 2, w, h }));
}

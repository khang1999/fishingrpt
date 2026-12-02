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

/** Narrowest fish drawn on a segment. A segment with no room for this shows only its highlight. */
export const MIN_FISH_WIDTH = 9;
const MAX_FISH_WIDTH = 18;
const FISH_PAD = 3;

/**
 * Where to draw the single fish of a Peak segment, relative to the segment's top-left corner, or null when the
 * segment is too narrow. The segment is never widened to fit it: a short Peak keeps its true width and its
 * highlight, and the rating is read from the readout instead.
 */
export function peakFish(segmentWidth: number, laneHeight: number): FishBox | null {
  const w = Math.min(MAX_FISH_WIDTH, segmentWidth - 2 * FISH_PAD, (laneHeight - 10) * FISH_ASPECT);
  if (!(w >= MIN_FISH_WIDTH)) return null;
  const h = w / FISH_ASPECT;
  return { x: (segmentWidth - w) / 2, y: (laneHeight - h) / 2, w, h };
}

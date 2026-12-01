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

/** Slots at least this wide hold fish side by side; narrower slots stack them. */
export const WIDE_SLOT = 30;
const GAP = 3;
const STACK_GAP = 1.5;

/** Fish in each row of a wide slot: a pair, then the rest centered beneath. */
const ROWS: Record<number, number[]> = { 1: [1], 2: [2], 3: [2, 1], 4: [2, 2] };

/**
 * Where to draw `count` fish (1 to 4) inside one hour's slot, as boxes relative to the slot's top-left
 * corner. A wide slot gets a small cluster: one fish centered, a pair, a pair over a single, or two pairs.
 * A narrow slot, such as a phone's hour, gets a short column. The group is centered in the lane.
 */
export function fishCluster(count: number, slotWidth: number, laneHeight: number): FishBox[] {
  const n = Math.max(0, Math.min(4, Math.round(count)));
  if (n === 0) return [];

  if (slotWidth < WIDE_SLOT) {
    const w = Math.min(14, Math.max(4, slotWidth - 2));
    const h = w / FISH_ASPECT;
    const total = n * h + (n - 1) * STACK_GAP;
    const top = (laneHeight - total) / 2;
    return Array.from({ length: n }, (_, i) => ({ x: (slotWidth - w) / 2, y: top + i * (h + STACK_GAP), w, h }));
  }

  const rows = ROWS[n];
  const w = Math.min(20, (slotWidth - 4 - GAP) / 2);
  const h = w / FISH_ASPECT;
  const total = rows.length * h + (rows.length - 1) * GAP;
  const top = (laneHeight - total) / 2;
  return rows.flatMap((inRow, r) => {
    const rowWidth = inRow * w + (inRow - 1) * GAP;
    const left = (slotWidth - rowWidth) / 2;
    return Array.from({ length: inRow }, (_, i) => ({ x: left + i * (w + GAP), y: top + r * (h + GAP), w, h }));
  });
}

import { describe, expect, it } from "vitest";

import { FISH_ASPECT, MIN_ROW_FISH_WIDTH, fishRow } from "./fish";

const LANE = 32;
const within = (boxes: ReturnType<typeof fishRow>, width: number, height: number) =>
  boxes.every((b) => b.x >= 0 && b.y >= 0 && b.x + b.w <= width && b.y + b.h <= height);

describe("fish rows", () => {
  it("draws three fish for High and four for Peak when there is room", () => {
    expect(fishRow(3, 90, LANE)).toHaveLength(3);
    expect(fishRow(4, 90, LANE)).toHaveLength(4);
  });

  it("always draws one row: every fish shares a top edge", () => {
    for (const width of [50, 60, 90, 200]) {
      for (const level of [3, 4]) {
        const boxes = fishRow(level, width, LANE);
        expect(new Set(boxes.map((b) => b.y)).size).toBeLessThanOrEqual(1);
      }
    }
  });

  it("keeps every fish inside its segment and the lane", () => {
    for (const width of [30, 40, 46, 52, 60, 90, 300]) {
      for (const level of [3, 4]) expect(within(fishRow(level, width, LANE), width, LANE)).toBe(true);
    }
  });

  it("never overlaps fish", () => {
    for (const width of [46, 60, 90]) {
      const boxes = fishRow(4, width, LANE);
      boxes.slice(1).forEach((b, i) => expect(b.x).toBeGreaterThanOrEqual(boxes[i].x + boxes[i].w));
    }
  });

  it("shrinks the fish to fit and leaves them out below the minimum size", () => {
    const roomy = fishRow(4, 120, LANE)[0].w;
    const snug = fishRow(4, 60, LANE)[0].w;
    expect(snug).toBeLessThan(roomy);
    expect(snug).toBeGreaterThanOrEqual(MIN_ROW_FISH_WIDTH);
    // A short segment keeps its highlight and shows no icons rather than crowding them
    expect(fishRow(4, 30, LANE)).toEqual([]);
    expect(fishRow(3, 20, LANE)).toEqual([]);
  });

  it("keeps the silhouette's proportions", () => {
    for (const b of fishRow(3, 90, LANE)) expect(b.w / b.h).toBeCloseTo(FISH_ASPECT);
  });

  it("draws nothing without a level", () => {
    expect(fishRow(0, 90, LANE)).toEqual([]);
  });
});

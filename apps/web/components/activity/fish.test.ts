import { describe, expect, it } from "vitest";

import { fishCluster } from "./fish";

const within = (boxes: ReturnType<typeof fishCluster>, width: number, height: number) =>
  boxes.every((b) => b.x >= 0 && b.y >= 0 && b.x + b.w <= width && b.y + b.h <= height);

describe("fish clusters", () => {
  it("draws one fish per level", () => {
    for (const slot of [11, 24, 38, 46]) {
      for (const level of [1, 2, 3, 4]) expect(fishCluster(level, slot, 34)).toHaveLength(level);
    }
  });

  it("draws nothing for an hour without a rating level", () => {
    expect(fishCluster(0, 38, 34)).toEqual([]);
  });

  it("keeps every fish inside its slot and the lane", () => {
    for (const slot of [9, 11, 14, 24, 29, 30, 38, 46, 60]) {
      for (const level of [1, 2, 3, 4]) expect(within(fishCluster(level, slot, 34), slot, 34)).toBe(true);
    }
  });

  it("never overlaps fish", () => {
    for (const slot of [11, 24, 38, 46]) {
      const boxes = fishCluster(4, slot, 34);
      for (const [i, a] of boxes.entries()) {
        for (const b of boxes.slice(i + 1)) {
          const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
          expect(apart).toBe(true);
        }
      }
    }
  });

  it("clusters in a wide slot and stacks in a narrow one", () => {
    const wide = fishCluster(4, 38, 34);
    expect(new Set(wide.map((b) => b.x)).size).toBe(2);
    expect(new Set(wide.map((b) => b.y)).size).toBe(2);
    const narrow = fishCluster(4, 11, 34);
    expect(new Set(narrow.map((b) => b.x)).size).toBe(1);
    expect(new Set(narrow.map((b) => b.y)).size).toBe(4);
  });

  it("centers a lone fish and a trailing single fish", () => {
    const [one] = fishCluster(1, 38, 34);
    expect(one.x + one.w / 2).toBeCloseTo(19);
    expect(one.y + one.h / 2).toBeCloseTo(17);
    const three = fishCluster(3, 38, 34);
    expect(three[2].x + three[2].w / 2).toBeCloseTo(19);
  });
});

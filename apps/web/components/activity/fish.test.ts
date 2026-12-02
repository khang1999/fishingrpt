import { describe, expect, it } from "vitest";

import { FISH_ASPECT, MIN_FISH_WIDTH, peakFish } from "./fish";

const LANE = 28;

describe("peak fish", () => {
  it("draws one fish, centered, when the segment has room", () => {
    const box = peakFish(80, LANE);
    expect(box).not.toBeNull();
    expect(box!.x + box!.w / 2).toBeCloseTo(40);
    expect(box!.y + box!.h / 2).toBeCloseTo(LANE / 2);
  });

  it("keeps the fish inside the segment and the lane at every width", () => {
    for (const width of [16, 20, 24, 30, 40, 80, 300]) {
      const b = peakFish(width, LANE);
      if (b) {
        expect(b.x).toBeGreaterThanOrEqual(0);
        expect(b.x + b.w).toBeLessThanOrEqual(width);
        expect(b.y).toBeGreaterThanOrEqual(0);
        expect(b.y + b.h).toBeLessThanOrEqual(LANE);
      }
    }
  });

  it("shrinks to fit, and leaves the icon out of a segment that is too narrow", () => {
    expect(peakFish(20, LANE)!.w).toBeLessThan(peakFish(80, LANE)!.w);
    expect(peakFish(20, LANE)!.w).toBeGreaterThanOrEqual(MIN_FISH_WIDTH);
    expect(peakFish(12, LANE)).toBeNull();
    expect(peakFish(2, LANE)).toBeNull();
  });

  it("keeps the silhouette's proportions", () => {
    const b = peakFish(80, LANE)!;
    expect(b.w / b.h).toBeCloseTo(FISH_ASPECT);
  });
});

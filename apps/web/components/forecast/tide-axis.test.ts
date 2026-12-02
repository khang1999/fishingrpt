import { describe, expect, it } from "vitest";

import { tideAxis } from "./tide-axis";

const axis = (low: number, high: number, plotHeight = 232, minSpan = 0.5) => tideAxis({ low, high, plotHeight, minSpan });

describe("tide axis", () => {
  it("fits a typical day in a range barely wider than the tide", () => {
    const a = axis(-0.1, 3.3);
    expect(a).toEqual({ min: -1, max: 4, step: 1 });
    // The old fixed padding drew this day on -2 to 5
    expect(a.max - a.min).toBeLessThan(7);
  });

  it("keeps negative heights below the datum and every height inside the bounds", () => {
    for (const [low, high] of [
      [-1.2, 5.4],
      [0.3, 2.9],
      [-0.4, 0.4],
      [1.5, 9.8],
    ]) {
      const a = axis(low, high);
      expect(a.min).toBeLessThanOrEqual(low);
      expect(a.max).toBeGreaterThanOrEqual(high);
    }
    expect(axis(-1.2, 5.4).min).toBeLessThan(0);
  });

  it("puts bounds on multiples of the step so every gridline is a round number", () => {
    for (const [low, high] of [
      [-0.1, 3.3],
      [0.2, 6.7],
      [-2.1, 11.4],
      [0.1, 0.9],
    ]) {
      const a = axis(low, high);
      expect(a.min / a.step).toBeCloseTo(Math.round(a.min / a.step));
      expect(a.max / a.step).toBeCloseTo(Math.round(a.max / a.step));
    }
  });

  it("keeps the gridlines to a handful", () => {
    for (const [low, high] of [
      [-0.1, 3.3],
      [-2, 12],
      [0, 1],
    ]) {
      const a = axis(low, high);
      expect((a.max - a.min) / a.step).toBeLessThanOrEqual(5);
    }
  });

  it("does not stretch a nearly flat day", () => {
    const a = axis(1.0, 1.1);
    expect(a.max - a.min).toBeLessThanOrEqual(3);
    expect(a.min).toBeLessThanOrEqual(1.0);
    expect(a.max).toBeGreaterThanOrEqual(1.1);
  });

  it("uses more of a short lane for the labels", () => {
    const tall = axis(-0.1, 3.3, 232);
    const short = axis(-0.1, 3.3, 188);
    expect(short.max - short.min).toBeGreaterThanOrEqual(tall.max - tall.min);
  });
});

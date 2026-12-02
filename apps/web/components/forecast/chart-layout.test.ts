import { describe, expect, it } from "vitest";

import { CHART_HEIGHT, COMPACT_CHART_HEIGHT, COMPACT_WIDTH, chartHeightFor, lanesBottom, lanesFor } from "./chart-layout";

describe("chart layout", () => {
  it("uses the compact layout below the breakpoint and the wide one at and above it", () => {
    expect(lanesFor(375)).toBe(lanesFor(COMPACT_WIDTH - 1));
    expect(lanesFor(COMPACT_WIDTH)).toBe(lanesFor(1440));
    expect(lanesFor(375).tide.height).toBeLessThan(lanesFor(1440).tide.height);
  });

  it("measures the chart before it has a width as a wide one", () => {
    expect(lanesFor(0)).toBe(lanesFor(1440));
  });

  it("keeps the lanes in order with no overlap at either size", () => {
    for (const width of [375, 1440]) {
      const l = lanesFor(width);
      const order = [l.tide, l.axis, l.periods, l.activity, l.wind, l.weather];
      order.slice(1).forEach((lane, i) => {
        expect(lane.top).toBeGreaterThanOrEqual(order[i].top + order[i].height);
      });
      expect(chartHeightFor(width)).toBeGreaterThanOrEqual(lanesBottom(l));
    }
  });

  // The loading placeholders and the pre-measure chart pick these heights with CSS classes
  it("matches the heights the placeholders reserve", () => {
    expect(COMPACT_CHART_HEIGHT).toBe(446);
    expect(CHART_HEIGHT).toBe(506);
  });
});

import { describe, expect, it } from "vitest";

import { getActiveSection } from "./report-sections";

const offsets = (tops: number[]) =>
  tops.map((top, i) => ({ id: `s${i}`, top }));

describe("getActiveSection", () => {
  it("returns null with no sections", () => {
    expect(getActiveSection([], 72, false)).toBeNull();
  });

  it("defaults to the first section before any has crossed the threshold", () => {
    expect(getActiveSection(offsets([120, 900, 1600]), 72, false)).toBe("s0");
  });

  it("picks the last section whose top has crossed the threshold", () => {
    expect(getActiveSection(offsets([-800, -40, 300]), 72, false)).toBe("s1");
  });

  it("treats a section exactly at the threshold as active", () => {
    expect(getActiveSection(offsets([-400, 72, 600]), 72, false)).toBe("s1");
  });

  it("selects the final section at the page bottom", () => {
    expect(getActiveSection(offsets([-1200, -300, 400]), 72, true)).toBe("s2");
  });
});

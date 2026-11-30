import { describe, expect, it } from "vitest";

import { LOCATIONS, findLocationByPathname, locationPath } from "./index";

describe("catalog paths", () => {
  it("round-trips every location through its canonical path", () => {
    for (const location of LOCATIONS) {
      expect(findLocationByPathname(locationPath(location))).toBe(location);
    }
  });

  it("produces trailing-slash paths for static export", () => {
    expect(locationPath(LOCATIONS[0])).toBe(
      "/us/virginia/virginia-beach/rudee-inlet/",
    );
  });

  it("ignores non-location paths", () => {
    expect(findLocationByPathname("/")).toBeUndefined();
    expect(findLocationByPathname("/explore/")).toBeUndefined();
    expect(findLocationByPathname("/us/virginia/")).toBeUndefined();
  });
});

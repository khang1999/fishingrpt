import { describe, expect, it } from "vitest";

import { CITIES, SPOTS, findSpotByPathname, getCity, spotPath, spotsInCity } from "./index";

describe("catalog", () => {
  it("round-trips every spot through its canonical path", () => {
    for (const spot of SPOTS) {
      expect(findSpotByPathname(spotPath(spot))).toBe(spot);
    }
  });

  it("produces trailing-slash paths for static export", () => {
    expect(spotPath(SPOTS[0])).toBe("/us/virginia/virginia-beach/rudee-inlet/");
  });

  it("ignores non-location paths", () => {
    expect(findSpotByPathname("/")).toBeUndefined();
    expect(findSpotByPathname("/explore/")).toBeUndefined();
    expect(findSpotByPathname("/us/virginia/")).toBeUndefined();
  });

  it("has unique ids and paths", () => {
    const ids = [...SPOTS, ...CITIES].map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    const paths = SPOTS.map(spotPath);
    expect(new Set(paths).size).toBe(paths.length);
  });

  it("links every spot to a city in the same state", () => {
    for (const spot of SPOTS) {
      const city = getCity(spot.cityId);
      expect(city, spot.id).toBeDefined();
      expect(city!.stateSlug).toBe(spot.stateSlug);
    }
  });

  it("gives every featured city at least one spot", () => {
    for (const city of CITIES.filter((c) => c.featured)) {
      expect(spotsInCity(city.id).length, city.id).toBeGreaterThan(0);
    }
  });

  it("uses valid timezones, coordinates and ZIP codes", () => {
    for (const spot of SPOTS) {
      expect(() => new Intl.DateTimeFormat("en-US", { timeZone: spot.timezone })).not.toThrow();
      expect(Math.abs(spot.coordinates.lat)).toBeLessThanOrEqual(90);
      expect(Math.abs(spot.coordinates.lon)).toBeLessThanOrEqual(180);
      for (const zip of spot.zipCodes) expect(zip).toMatch(/^\d{5}$/);
    }
  });
});

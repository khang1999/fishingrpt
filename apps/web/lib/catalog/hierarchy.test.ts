import { describe, expect, it } from "vitest";

import {
  cityCrumbs,
  findCity,
  findState,
  formatMiles,
  locationCount,
  nearbySpots,
  spotCrumbs,
  statesInCountry,
} from "./hierarchy";
import { CITIES, getSpot } from "./index";

describe("catalog hierarchy", () => {
  it("groups every city under its state, alphabetically", () => {
    const states = statesInCountry("us");
    expect(states.map((s) => s.stateName)).toEqual([...states.map((s) => s.stateName)].sort());
    expect(states.flatMap((s) => s.cities)).toHaveLength(CITIES.length);
    expect(findState("us", "virginia")?.cities.map((c) => c.id)).toContain("virginia-beach");
    expect(findState("us", "atlantis")).toBeUndefined();
  });

  it("builds breadcrumbs from country down to the spot", () => {
    const spot = getSpot("rudee-inlet")!;
    expect(spotCrumbs(spot)).toEqual([
      { name: "United States", path: "/us/" },
      { name: "Virginia", path: "/us/virginia/" },
      { name: "Virginia Beach", path: "/us/virginia/virginia-beach/" },
      { name: "Rudee Inlet", path: "/us/virginia/virginia-beach/rudee-inlet/" },
    ]);
    expect(cityCrumbs(findCity("us", "virginia", "virginia-beach")!)).toHaveLength(3);
  });

  it("lists nearby spots closest first, keeping the same city", () => {
    const nearby = nearbySpots(getSpot("rudee-inlet")!);
    expect(nearby.map((n) => n.spot.id)).not.toContain("rudee-inlet");
    expect(nearby.map((n) => n.distanceKm)).toEqual([...nearby.map((n) => n.distanceKm)].sort((a, b) => a - b));
    expect(nearby.filter((n) => n.spot.cityId === "virginia-beach")).toHaveLength(5);
    expect(nearby.every((n) => n.spot.stateSlug !== "california")).toBe(true);
  });

  it("pluralizes counts and formats miles", () => {
    expect(locationCount(1)).toBe("1 fishing location");
    expect(locationCount(6)).toBe("6 fishing locations");
    expect(formatMiles(0.2)).toBe("1 mi");
    expect(formatMiles(16.09)).toBe("10 mi");
  });
});

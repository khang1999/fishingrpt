import { describe, expect, it } from "vitest";

import { editDistance, nearestSpots, normalize, searchCatalog } from "./search";

const names = (q: string) => searchCatalog(q).map((r) => r.entry.name);

describe("normalize and edit distance", () => {
  it("folds case, accents and punctuation", () => {
    expect(normalize("  Chesapeake Bay Bridge-Tunnel ")).toBe("chesapeake bay bridge tunnel");
    expect(normalize("Montaük")).toBe("montauk");
  });

  it("counts transpositions as one edit", () => {
    expect(editDistance("virgnia", "virginia")).toBe(1);
    expect(editDistance("hteras", "hatteras")).toBe(2);
    expect(editDistance("abc", "abc")).toBe(0);
  });
});

describe("catalog search", () => {
  it("returns a city first, then the fishing spots in it", () => {
    const results = names("Virginia Beach");
    expect(results[0]).toBe("Virginia Beach");
    expect(results).toEqual(
      expect.arrayContaining(["Rudee Inlet", "Lynnhaven Inlet", "Virginia Beach Fishing Pier", "Sandbridge Beach"]),
    );
    expect(searchCatalog("Virginia Beach")[0].entry.kind).toBe("city");
  });

  it("matches partial names as the visitor types", () => {
    expect(names("rud")[0]).toBe("Rudee Inlet");
    expect(names("lynn")[0]).toBe("Lynnhaven Inlet");
  });

  it("tolerates misspellings", () => {
    expect(names("rudy inlet")[0]).toBe("Rudee Inlet");
    expect(names("hateras")[0]).toBe("Hatteras Inlet");
    expect(names("montak")[0]).toBe("Montauk");
    expect(names("virgina beach")[0]).toBe("Virginia Beach");
    expect(names("galvston")[0]).toBe("Galveston");
  });

  it("finds locations by ZIP code, exact or partial", () => {
    const results = searchCatalog("23451");
    expect(results[0].entry.name).toBe("Virginia Beach");
    expect(results.map((r) => r.entry.name)).toContain("Rudee Inlet");
    expect(names("2345")).toContain("Sandbridge Beach");
    expect(names("99999")).toEqual([]);
  });

  it("finds spots by type and local aliases", () => {
    expect(names("pier")).toContain("Virginia Beach Fishing Pier");
    expect(searchCatalog("pier").every((r) => r.entry.kind === "spot" && r.entry.type === "pier")).toBe(true);
    expect(names("obx")[0]).toBe("Outer Banks");
    expect(names("cbbt")[0]).toBe("Chesapeake Bay Bridge-Tunnel");
  });

  it("returns nothing for an empty or unmatched query", () => {
    expect(searchCatalog("   ")).toEqual([]);
    expect(searchCatalog("zzzzqqq")).toEqual([]);
  });

  it("adds distance when the visitor's position is known", () => {
    const [first] = searchCatalog("inlet", { near: { lat: 36.85, lon: -75.98 } });
    expect(first.distanceKm).not.toBeNull();
    expect(first.entry.name).toBe("Rudee Inlet");
  });
});

describe("nearest spots", () => {
  it("orders spots by distance", () => {
    const [a, b] = nearestSpots({ lat: 24.55, lon: -81.8 }, 2);
    expect(a.spot.name).toBe("Key West Harbor");
    expect(a.distanceKm).toBeLessThan(b.distanceKm);
  });
});

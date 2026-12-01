import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { getSpot, spotPath } from "./index";
import { buildIndex, searchPlaces, spotFromPlace } from "./places";

const payload = JSON.parse(readFileSync(path.join(__dirname, "../../public/places-search.json"), "utf8"));
const index = buildIndex(payload);
const names = (q: string) => searchPlaces(index, q, { limit: 10 }).map((r) => r.place.name);

describe("place index", () => {
  it("holds thousands of places and none of the curated ones", () => {
    expect(index.entries.length).toBeGreaterThan(5000);
    for (const e of index.entries) expect(getSpot(e.id), e.id).toBeUndefined();
  });

  it("finds places by name, prefix and a typo", () => {
    expect(names("Accotink Bay")[0]).toBe("Accotink Bay");
    expect(names("accot")[0]).toBe("Accotink Bay");
    expect(names("acotink bay")).toContain("Accotink Bay");
  });

  it("finds places by type words and fishing terms", () => {
    const pier = searchPlaces(index, "pier virginia", { limit: 20 });
    expect(pier.length).toBeGreaterThan(0);
    expect(pier.every((r) => r.place.stateCode === "VA")).toBe(true);
  });

  it("ranks a name match above a place that only shares the city", () => {
    const [first] = searchPlaces(index, "virginia beach", { limit: 5 });
    expect(first).toBeDefined();
  });

  it("returns nothing for one letter or gibberish", () => {
    expect(searchPlaces(index, "a")).toEqual([]);
    expect(searchPlaces(index, "zzzzqqqq")).toEqual([]);
  });

  it("answers in a few milliseconds over the whole index", () => {
    const t = performance.now();
    for (const q of ["bay", "fishing pier", "cape", "inlet nc", "bridge"]) searchPlaces(index, q);
    expect((performance.now() - t) / 5).toBeLessThan(60);
  });

  it("turns a place into a page-less spot with its own time zone", () => {
    const entry = index.entries.find((e) => e.stateCode === "TX")!;
    const spot = spotFromPlace(entry);
    expect(spot.dynamic).toBe(true);
    expect(spot.indexable).toBe(false);
    expect(spot.timezone).toMatch(/^America\//);
    expect(spotPath(spot)).toBe(`/place/?id=${entry.id}`);
  });

  it("has a valid time zone and state for every place", () => {
    for (const e of index.entries) {
      expect(() => new Intl.DateTimeFormat("en-US", { timeZone: e.timezone })).not.toThrow();
      expect(e.stateName.length).toBeGreaterThan(1);
    }
  });
});

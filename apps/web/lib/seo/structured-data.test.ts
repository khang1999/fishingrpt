import { describe, expect, it } from "vitest";

import { getSpot } from "@/lib/catalog";
import { spotCrumbs } from "@/lib/catalog/hierarchy";

import { breadcrumbSchema, graph, serializeJsonLd, spotPageSchema } from "./structured-data";

describe("structured data", () => {
  it("numbers breadcrumbs from 1 with absolute URLs", () => {
    const list = breadcrumbSchema([
      { name: "United States", path: "/us/" },
      { name: "Virginia", path: "/us/virginia/" },
    ]) as { itemListElement: { position: number; item: string }[] };
    expect(list.itemListElement.map((i) => [i.position, i.item])).toEqual([
      [1, "https://fishingrpt.com/us/"],
      [2, "https://fishingrpt.com/us/virginia/"],
    ]);
  });

  it("describes a location page as a WebPage about a Place", () => {
    const spot = getSpot("rudee-inlet")!;
    const data = spotPageSchema(spot, { title: "Rudee Inlet", description: "d" }, spotCrumbs(spot)) as {
      url: string;
      about: { geo: { latitude: number }; address: { addressRegion: string } };
    };
    expect(data.url).toBe("https://fishingrpt.com/us/virginia/virginia-beach/rudee-inlet/");
    expect(data.about.geo.latitude).toBe(spot.coordinates.lat);
    expect(data.about.address.addressRegion).toBe("VA");
  });

  it("escapes markup so the JSON cannot end its script tag", () => {
    expect(serializeJsonLd(graph({ name: "</script><script>" }))).not.toContain("</script>");
  });
});

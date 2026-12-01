import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { ActivityLevel } from "@/lib/activity/engine";

import { FishActivityRating } from "./FishActivityRating";

const render = (props: Parameters<typeof FishActivityRating>[0]) =>
  renderToStaticMarkup(createElement(FishActivityRating, props));

const count = (html: string, token: string) => html.split(token).length - 1;

describe("FishActivityRating", () => {
  it.each([
    [1, "Low"],
    [2, "Moderate"],
    [3, "High"],
    [4, "Peak"],
  ] as [ActivityLevel, string][])("shows four fish with %i active and the label %s", (level, label) => {
    const html = render({ level });
    expect(count(html, "<svg")).toBe(4);
    expect(count(html, "text-accent")).toBe(level);
    expect(count(html, "text-rule-strong")).toBe(4 - level);
    expect(html).toContain(`>${label}<`);
    expect(html).toContain(`aria-label="Fishing activity ${level} of 4, ${label}.`);
  });

  it("states what the rating leaves out", () => {
    expect(render({ level: 4 })).toContain("does not account for weather, wind, waves or other hazards");
  });

  it("shows four muted fish and says unavailable when there is no rating", () => {
    const html = render({ level: null, missing: ["tides"] });
    expect(count(html, "<svg")).toBe(4);
    expect(count(html, "text-accent")).toBe(0);
    expect(html).toContain(">Unavailable<");
    expect(html).toContain("Unavailable: needs tide predictions");
  });

  it("keeps all four fish for both variants and can hide the label", () => {
    for (const variant of ["compact", "standard"] as const) {
      const html = render({ level: 2, variant, showLabel: false });
      expect(count(html, "<svg")).toBe(4);
      expect(html).not.toContain(">Moderate<");
    }
  });

  it("exposes one image to assistive technology, not four icons", () => {
    const html = render({ level: 3 });
    expect(count(html, 'role="img"')).toBe(1);
    expect(count(html, 'aria-hidden="true"')).toBeGreaterThanOrEqual(5);
  });
});

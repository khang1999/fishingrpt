import { describe, expect, it } from "vitest";

import { toDatasetState } from "@/lib/hooks/dataset-state";
import { resolveSelectedDate, dateParam } from "@/lib/forecast/selected-date";

import {
  DEFAULT_PREFERENCES,
  normalizeTidalWindow,
  parseIdList,
  parsePreferences,
  pushRecent,
  toggleInList,
} from "./schema";

describe("preferences", () => {
  it("falls back to defaults field by field", () => {
    expect(parsePreferences(null)).toEqual(DEFAULT_PREFERENCES);
    expect(parsePreferences({ windUnit: "mph", heightUnit: "yards", timeFormat: "24h" })).toEqual({
      ...DEFAULT_PREFERENCES,
      windUnit: "mph",
      timeFormat: "24h",
    });
  });

  it("clamps the tidal window to 0.5–4 hours in 30-minute steps", () => {
    expect(normalizeTidalWindow(2.2)).toBe(2);
    expect(normalizeTidalWindow(2.3)).toBe(2.5);
    expect(normalizeTidalWindow(9)).toBe(4);
    expect(normalizeTidalWindow(0)).toBe(0.5);
    expect(normalizeTidalWindow("3")).toBe(2);
  });

  it("keeps known ids only, deduplicated", () => {
    const known = (id: string) => id !== "gone";
    expect(parseIdList(["a", "gone", "a", 3, "b"], known)).toEqual(["a", "b"]);
    expect(parseIdList("a,b", known)).toEqual([]);
  });

  it("orders recents most recent first", () => {
    expect(pushRecent(["a", "b", "c"], "c")).toEqual(["c", "a", "b"]);
    expect(pushRecent(["a", "b"], "z", 2)).toEqual(["z", "a"]);
  });

  it("toggles favorites", () => {
    expect(toggleInList(["a"], "b")).toEqual(["a", "b"]);
    expect(toggleInList(["a", "b"], "a")).toEqual(["b"]);
  });
});

describe("selected date", () => {
  const TZ = "America/New_York";
  const NOW = Date.parse("2026-12-01T03:00:00Z"); // still Nov 30 in New York

  it("uses the location's today", () => {
    expect(resolveSelectedDate(null, TZ, NOW)).toEqual({ date: "2026-11-30", today: "2026-11-30", offset: 0 });
  });

  it("accepts dates inside the forecast week", () => {
    expect(resolveSelectedDate("2026-12-06", TZ, NOW).offset).toBe(6);
  });

  it("falls back to today for past, distant or malformed dates", () => {
    for (const param of ["2026-11-29", "2026-12-07", "tomorrow", "2026-13-01"]) {
      expect(resolveSelectedDate(param, TZ, NOW).date).toBe("2026-11-30");
    }
  });

  it("omits the parameter for today", () => {
    expect(dateParam("2026-11-30", "2026-11-30")).toBeNull();
    expect(dateParam("2026-12-02", "2026-11-30")).toBe("2026-12-02");
  });
});

describe("dataset state", () => {
  const meta = {
    fetchedAt: "2026-11-30T10:00:00Z",
    expiresAt: "2026-11-30T11:00:00Z",
    sources: [],
    isDemonstration: true,
  };

  it("marks expired data as stale", () => {
    const state = toDatasetState({ status: "available", meta, data: 1 }, Date.parse("2026-11-30T12:00:00Z"));
    expect(state.status).toBe("stale");
  });

  it("keeps fresh data available and passes unavailable through", () => {
    expect(toDatasetState({ status: "available", meta, data: 1 }, Date.parse("2026-11-30T10:30:00Z")).status).toBe(
      "available",
    );
    expect(toDatasetState({ status: "unavailable", reason: "x" }, 0)).toEqual({ status: "unavailable", reason: "x" });
  });
});

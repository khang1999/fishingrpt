import { describe, expect, it } from "vitest";

import type { DataSource } from "@/lib/types";

import { sourceLines } from "./sources";

const source: DataSource = {
  provider: "NOAA CO-OPS",
  stationId: "8639208",
  stationName: "Rudee Inlet entrance",
  kind: "predicted",
  isNearbyStation: false,
  distanceKm: 0.4,
};

const meta = (fetchedAt: string) => ({
  fetchedAt,
  expiresAt: "2026-11-30T20:00:00Z",
  sources: [source],
  isDemonstration: false,
});

describe("sourceLines", () => {
  it("describes loaded and loading datasets and skips unavailable ones", () => {
    const lines = sourceLines(
      [
        {
          label: "Tides",
          state: { status: "available", meta: meta("2026-11-30T12:00:00Z"), data: {} },
          extra: "datum MLLW",
        },
        { label: "Weather", state: { status: "loading" } },
        { label: "Water", state: { status: "unavailable", reason: "No station" } },
      ],
      Date.parse("2026-11-30T12:10:00Z"),
    );
    expect(lines).toEqual([
      "Tides: NOAA CO-OPS · Rudee Inlet entrance (8639208) · predicted, datum MLLW",
      "Weather: loading",
    ]);
  });

  it("gives the age of stale data", () => {
    const [line] = sourceLines(
      [{ label: "Tides", state: { status: "stale", meta: meta("2026-11-30T10:00:00Z"), data: {} } }],
      Date.parse("2026-11-30T12:00:00Z"),
    );
    expect(line).toMatch(/out of date, updated 2 h ago$/);
  });
});

import { describe, expect, it } from "vitest";

import { addDays, localDayRange, zonedParts } from "@/lib/format/time";
import type { AstronomyData, LocalDate } from "@/lib/types";

import fixture from "./fixtures/battery-ny-2026-06.json";
import { buildActivityModel, hourContaining, levelFor, type ActivityModel, type ActivityReading } from "./engine";
import { H, regularTides, scenario } from "./test-support";

const level = (r: ActivityReading) => (r.available ? r.level : null);
const levelAt = (m: ActivityModel, t: number) => level(m.at(t));

describe("rating from factors", () => {
  it("is one plus the number of factors that hold", () => {
    const none = { tide: null, light: null, solunar: null };
    expect(levelFor(none)).toBe(1);
    expect(levelFor({ ...none, tide: { direction: "rising" } })).toBe(2);
    expect(levelFor({ ...none, tide: { direction: "rising" }, light: { kind: "dawn" } })).toBe(3);
    expect(
      levelFor({
        tide: { direction: "falling" },
        light: { kind: "dusk" },
        solunar: { type: "minor", start: "", end: "", event: "moonset", eventTime: "" },
      }),
    ).toBe(4);
  });

  it("rates each level at a place where that many factors hold", () => {
    // Slack at 15 (high tide), no light, no period: Low
    // Moving at 12.5, no light, no period: Moderate; with a minor period: High; at dawn inside a major period: Peak
    const { model, at } = scenario({
      periods: [
        [12, 13, "minor"],
        [5, 7, "major"],
      ],
    });
    expect(levelAt(model, at(15))).toBe(1);
    expect(levelAt(model, at(11))).toBe(2);
    expect(levelAt(model, at(12.5))).toBe(3);
    expect(levelAt(model, at(5.25))).toBe(4);
  });

  it("explains the factors behind a rating", () => {
    const { model, at } = scenario({ periods: [[5, 7, "major"]] });
    const reading = model.at(at(5.25));
    expect(reading).toMatchObject({
      available: true,
      level: 4,
      factors: { tide: { direction: "falling" }, light: { kind: "dawn" }, solunar: { type: "major" } },
    });
  });
});

describe("factor boundaries", () => {
  it("treats the first and last sixth of a rise or fall as slack", () => {
    // High at 3 and low at 9: moving from 4 to 8
    const { model, at } = scenario();
    expect(levelAt(model, at(3.99))).toBe(1);
    expect(levelAt(model, at(4))).toBe(2);
    expect(levelAt(model, at(7.99))).toBe(2);
    expect(levelAt(model, at(8))).toBe(1);
  });

  it("reports the direction of the tide", () => {
    const { model, at } = scenario();
    const f = (h: number) => {
      const r = model.at(at(h));
      return r.available ? r.factors.tide?.direction : undefined;
    };
    expect(f(0)).toBe("rising"); // low at -3, high at 3
    expect(f(6)).toBe("falling");
    expect(f(12)).toBe("rising");
  });

  it("starts low light an hour before sunrise, or at first light when twilight is longer", () => {
    // Sunrise 5:30, first light 4:55 (35 minutes before), so one hour before sunrise is earlier: 4:30
    const { model, at } = scenario({ tides: regularTides() });
    const dawn = (h: number) => {
      const r = model.at(at(h));
      return r.available ? r.factors.light?.kind : undefined;
    };
    expect(dawn(4.49)).toBeUndefined();
    expect(dawn(4.5)).toBe("dawn");
    expect(dawn(6.49)).toBe("dawn");
    expect(dawn(6.5)).toBeUndefined();

    // A long twilight (90 minutes) is wider than the one hour margin
    const long = scenario({ sun: { sunrise: 5.5, sunset: 20.25, first: 4, last: 22 } });
    const light = (h: number) => {
      const r = long.model.at(long.at(h));
      return r.available ? r.factors.light?.kind : undefined;
    };
    expect(light(3.99)).toBeUndefined();
    expect(light(4)).toBe("dawn");
    expect(light(21.99)).toBe("dusk");
    expect(light(22)).toBeUndefined();
  });

  it("includes the start of a solunar period and excludes its end", () => {
    const { model, at } = scenario({ periods: [[12, 13.5, "major"]] });
    // The tide is moving from 10 to 14, so the period adds one point
    expect(levelAt(model, at(11.99))).toBe(2);
    expect(levelAt(model, at(12))).toBe(3);
    expect(levelAt(model, at(13.49))).toBe(3);
    expect(levelAt(model, at(13.5))).toBe(2);
  });

  it("counts overlapping major and minor periods once", () => {
    const { model, at } = scenario({
      periods: [
        [12, 14, "major"],
        [13, 14.5, "minor"],
      ],
    });
    expect(levelAt(model, at(13.5))).toBe(3);
  });

  it("counts a dusk that overlaps the next dawn once", () => {
    // Far north in midsummer: dusk (22:30 to 00:30) runs into the next dawn (00:00 to 02:00)
    const { model, at } = scenario({ sun: { sunrise: 1, sunset: 23.5, first: null, last: null } });
    const overlap = model.at(at(24.25));
    expect(overlap.available && overlap.factors.light).toBeTruthy();
    // Tide moving plus light is High, not Peak
    expect(level(overlap)).toBe(3);
  });
});

describe("missing data", () => {
  it("is unavailable, never Low, without tide predictions", () => {
    const { model, at, range } = scenario({ tides: null });
    expect(model.at(at(12))).toEqual({ available: false, missing: ["tides"] });
    const day = model.day(range);
    expect(day.level).toBeNull();
    expect(day.missing).toEqual(["tides"]);
    expect(day.windows).toEqual([]);
  });

  it("is unavailable without astronomy data", () => {
    const { model, at } = scenario({ astronomy: false });
    const r = model.at(at(12));
    expect(r.available).toBe(false);
    expect(r.available ? [] : r.missing).toEqual(["sunlight", "solunar"]);
  });

  it("is unavailable on a day without a sunrise or sunset", () => {
    const { model, at, range } = scenario({ sun: null });
    expect(model.at(at(12))).toEqual({ available: false, missing: ["sunlight"] });
    expect(model.day(range).level).toBeNull();
  });

  it("is unavailable outside the span the tide predictions cover", () => {
    const { model, at } = scenario({
      tides: [
        [-3, "low"],
        [3, "high"],
        [9, "low"],
      ],
    });
    expect(levelAt(model, at(8))).toBe(1);
    expect(model.at(at(10))).toEqual({ available: false, missing: ["tides"] });
    expect(model.at(at(-4))).toEqual({ available: false, missing: ["tides"] });
  });

  it("treats two tide events of the same type in a row as a gap", () => {
    const { model, at } = scenario({
      tides: [
        [-3, "low"],
        [3, "high"],
        [9, "high"],
        [15, "low"],
      ],
    });
    expect(levelAt(model, at(1))).toBe(2);
    expect(model.at(at(6))).toEqual({ available: false, missing: ["tides"] });
    expect(levelAt(model, at(12))).toBe(2);
  });

  it("does not rate the edges of the solunar data it cannot see", () => {
    const { model, at } = scenario();
    // Astronomy starts at the previous local midnight; the first hour could miss a period from before it
    expect(model.at(at(-24 + 0.5)).available).toBe(false);
    expect(model.at(at(-24 + 1.5)).available).toBe(true);
  });

  it("makes the whole day unavailable when any hour cannot be rated", () => {
    const { model, range } = scenario({
      tides: [
        [-3, "low"],
        [3, "high"],
        [9, "low"],
      ],
    });
    const day = model.day(range);
    expect(day.level).toBeNull();
    expect(day.missing).toContain("tides");
    // Hours that can be rated still are
    expect(day.hours.some((h) => h.reading.available)).toBe(true);
  });
});

describe("midnight", () => {
  it("rates the hours either side of a period that crosses midnight", () => {
    // Tide rising 22 to 26 (moving), period 23 to 25
    const { model, at } = scenario({ periods: [[23, 25, "major"]] });
    expect(levelAt(model, at(23.5))).toBe(3);
    expect(levelAt(model, at(24.5))).toBe(3);
    expect(levelAt(model, at(22.5))).toBe(2);
    expect(levelAt(model, at(25.5))).toBe(2);
  });

  it("lists a window that crosses midnight on both days, clipped at midnight", () => {
    const today = scenario({ periods: [[23, 25, "major"]] });
    const tomorrow = scenario({ periods: [[23, 25, "major"]], date: "2026-06-11" });
    // Windows for the tide moving at 22 to 26 inside the period 23 to 25
    const w1 = today.model.windows(today.range);
    const evening = w1.find((w) => w.start === today.at(23));
    expect(evening).toMatchObject({ start: today.at(23), end: today.range.end, level: 3 });
    // The same instants seen from the next day's range
    const w2 = today.model.windows(tomorrow.range);
    expect(w2[0]).toMatchObject({ start: tomorrow.range.start, end: today.at(25), level: 3 });
  });
});

describe("time zones and daylight saving", () => {
  it("gives the same rating for the same local clock in different zones", () => {
    const base = { periods: [[5, 7, "major"]] as [number, number, "major"][] };
    const ny = scenario({ ...base });
    const la = scenario({ ...base, tz: "America/Los_Angeles" });
    const tokyo = scenario({ ...base, tz: "Asia/Tokyo" });
    const clock = (s: ReturnType<typeof scenario>) =>
      s.model.day(s.range).hours.map((h) => level(h.reading));
    expect(clock(la)).toEqual(clock(ny));
    expect(clock(tokyo)).toEqual(clock(ny));
  });

  it("uses the location's local day, not the visitor's", () => {
    // Local midnight in Tokyo is 15:00 UTC the day before
    const tokyo = scenario({ tz: "Asia/Tokyo", date: "2026-06-10" });
    expect(new Date(tokyo.range.start).toISOString()).toBe("2026-06-09T15:00:00.000Z");
    expect(tokyo.model.day(tokyo.range).hours).toHaveLength(24);
  });

  const hoursOfDay = (date: LocalDate) => {
    const s = scenario({ date });
    return {
      hours: s.model.day(s.range).hours,
      tz: s.tz,
      range: s.range,
      day: s.model.day(s.range),
    };
  };

  it("has 23 hourly ratings on a spring-forward day, skipping the missing local hour", () => {
    const { hours, tz, range } = hoursOfDay("2026-03-08");
    expect(hours).toHaveLength(23);
    expect(hours[0].start).toBe(range.start);
    expect(hours[hours.length - 1].end).toBe(range.end);
    const localHours = hours.map((h) => zonedParts(h.start, tz).hour);
    expect(localHours).not.toContain(2);
    expect(localHours.slice(0, 4)).toEqual([0, 1, 3, 4]);
    for (const [i, h] of hours.entries()) if (i > 0) expect(h.start).toBe(hours[i - 1].end);
  });

  it("has 25 hourly ratings on a fall-back day, repeating the local hour", () => {
    const { hours, tz, range } = hoursOfDay("2026-11-01");
    expect(hours).toHaveLength(25);
    expect(hours[hours.length - 1].end).toBe(range.end);
    const localHours = hours.map((h) => zonedParts(h.start, tz).hour);
    expect(localHours.filter((h) => h === 1)).toHaveLength(2);
  });

  it("rates every hour of a daylight-saving day", () => {
    for (const date of ["2026-03-08", "2026-11-01"] as LocalDate[]) {
      const { day } = hoursOfDay(date);
      expect(day.missing).toEqual([]);
      expect(day.level).not.toBeNull();
    }
  });
});

describe("daily rating", () => {
  it("is the highest level held for two consecutive hourly ratings", () => {
    // Dawn 4:30 to 6:30 with tide moving 4 to 8.
    // Period 5 to 7: only the 5:30 hour has all three factors, so no two consecutive hours are Peak.
    const one = scenario({ periods: [[5, 7, "major"]] });
    const hours = one.model.day(one.range).hours;
    expect(level(hours[4].reading)).toBe(3); // 4:30 midpoint: tide and dawn
    expect(level(hours[5].reading)).toBe(4);
    expect(level(hours[6].reading)).toBe(3);
    expect(one.model.day(one.range).level).toBe(3);

    // Period 4:30 to 7:30 adds a second Peak hour
    const two = scenario({ periods: [[4.5, 7.5, "major"]] });
    expect(two.model.day(two.range).level).toBe(4);
  });

  it("is Moderate when low light never meets a moving tide", () => {
    // Sunrise at 03:00 and sunset at 21:00 fall in slack water, and no period is in play
    const { model, range } = scenario({ sun: { sunrise: 3, sunset: 21, first: null, last: null } });
    const day = model.day(range);
    expect(day.level).toBe(2);
    expect(day.windows).toEqual([]);
  });

  it("is deterministic", () => {
    const a = scenario({ periods: [[5, 7, "major"]] });
    const b = scenario({ periods: [[5, 7, "major"]] });
    expect(a.model.day(a.range)).toEqual(b.model.day(b.range));
  });
});

describe("highlights", () => {
  it("keeps the strongest windows, in time order, as High and Peak spans", () => {
    const { model, range } = scenario({ periods: [[5, 6, "major"]] });
    const windows = model.windows(range);
    expect(windows.length).toBeGreaterThanOrEqual(2);
    const out = model.highlights(range, 1);
    // One window: the one with the Peak, whole, with its High edges and its Peak
    const lead = windows.find((w) => w.peaks.length > 0)!;
    expect(out[0].start).toBe(lead.start);
    expect(out[out.length - 1].end).toBe(lead.end);
    expect(out.some((s) => s.level === 4)).toBe(true);
    expect(out.every((s) => s.level === 3 || s.level === 4)).toBe(true);
  });

  it("never shows more than a couple of windows, and fewer when the day has fewer", () => {
    const { model, range } = scenario({ periods: [[5, 6, "major"]] });
    const count = (spans: { start: number; end: number }[]) =>
      spans.filter((s, i) => i === 0 || s.start !== spans[i - 1].end).length;
    expect(count(model.highlights(range))).toBeLessThanOrEqual(2);
    expect(count(model.highlights(range, 1))).toBe(1);
    expect(model.highlights({ start: range.start, end: range.start + 3_600_000 })).toEqual([]);
  });

  it("does not change what the model rates", () => {
    const { model, range } = scenario({ periods: [[5, 6, "major"]] });
    const before = JSON.stringify(model.windows(range));
    model.highlights(range);
    expect(JSON.stringify(model.windows(range))).toBe(before);
  });
});

describe("rating spans", () => {
  it("cuts the day at the exact instants the rating changes, not at whole hours", () => {
    const { model, at, range } = scenario({ periods: [[5, 6, "major"]] });
    const spans = model.spans(range);
    // Dawn 4:30 to 6:30 with a tide moving 4 to 8: High 4:30 to 5, Peak 5 to 6, High 6 to 6:30
    const favorable = spans.filter((s) => s.level !== null && s.level >= 3);
    expect(favorable.slice(0, 3)).toEqual([
      { start: at(4.5), end: at(5), level: 3 },
      { start: at(5), end: at(6), level: 4 },
      { start: at(6), end: at(6.5), level: 3 },
    ]);
  });

  it("covers the range without gaps or overlaps and agrees with the rating at every instant", () => {
    const { model, range } = scenario({ periods: [[5, 6, "major"]] });
    const spans = model.spans(range);
    expect(spans[0].start).toBe(range.start);
    expect(spans[spans.length - 1].end).toBe(range.end);
    spans.slice(1).forEach((s, i) => expect(s.start).toBe(spans[i].end));
    for (const s of spans) {
      const reading = model.at(s.start + (s.end - s.start) / 2);
      expect(s.level).toBe(reading.available ? reading.level : null);
    }
  });

  it("merges neighbors with the same rating", () => {
    const { model, range } = scenario({ periods: [[5, 6, "major"]] });
    const spans = model.spans(range);
    spans.slice(1).forEach((s, i) => expect(s.level).not.toBe(spans[i].level));
  });

  it("marks where the rating cannot be computed with a null level", () => {
    const { model, range } = scenario({ tides: null });
    expect(model.spans(range).every((s) => s.level === null)).toBe(true);
  });

  it("leaves the hourly ratings alone", () => {
    const { model, range } = scenario({ periods: [[5, 6, "major"]] });
    expect(model.hours(range)).toHaveLength(24);
  });
});

describe("best fishing windows", () => {
  it("lists windows that contain Peak as primary and the rest as secondary, with exact boundaries", () => {
    const { model, at, range } = scenario({ periods: [[4.5, 6.5, "major"]] });
    expect(model.windows(range)).toEqual([
      { start: at(4.5), end: at(6.5), level: 4, peaks: [{ start: at(4.5), end: at(6.5) }], kind: "primary" },
      // Evening: tide falling 16 to 20 meets dusk from 19:15 (sunset 20:15 minus an hour)
      { start: at(20.25 - 1), end: at(20), level: 3, peaks: [], kind: "secondary" },
    ]);
  });

  it("treats High windows as primary when there is no Peak window", () => {
    const { model, at, range } = scenario();
    expect(model.windows(range)).toEqual([
      { start: at(4.5), end: at(6.5), level: 3, peaks: [], kind: "primary" },
      { start: at(20.25 - 1), end: at(20), level: 3, peaks: [], kind: "primary" },
    ]);
  });

  it("keeps High either side of Peak in one window and calls out the Peak part", () => {
    // Dawn 4:30 to 6:30 and a tide moving 4 to 8; a period from 5 to 6 is Peak, the rest of dawn is High
    const { model, at, range } = scenario({ periods: [[5, 6, "major"]] });
    const [dawn] = model.windows(range);
    expect(dawn).toEqual({
      start: at(4.5),
      end: at(6.5),
      level: 4,
      peaks: [{ start: at(5), end: at(6) }],
      kind: "primary",
    });
  });

  it("merges boundaries inside a run, such as an overlapping minor period", () => {
    const { model, at, range } = scenario({
      periods: [
        [4.5, 6.5, "major"],
        [5, 6, "minor"],
      ],
    });
    expect(model.windows(range)[0]).toMatchObject({ start: at(4.5), end: at(6.5), peaks: [{ start: at(4.5), end: at(6.5) }] });
  });

  it("does not list runs shorter than thirty minutes", () => {
    // Dusk would start at 19:40 and the tide stops moving at 20:00: a 20 minute run
    const { model, range } = scenario({ sun: { sunrise: 5.5, sunset: 20.667, first: null, last: null } });
    const evening = model.windows(range).filter((w) => w.start > range.start + 12 * H);
    expect(evening).toEqual([]);
  });

  it("has no windows on a day that never reaches High", () => {
    const { model, range } = scenario({ sun: { sunrise: 3, sunset: 21, first: null, last: null } });
    expect(model.windows(range)).toEqual([]);
  });
});

describe("independence from user preferences and weather", () => {
  it("takes only tide events, astronomy and a time zone", () => {
    // The model has no parameter for tidal windows or weather, so neither can change a rating
    const { model } = scenario();
    expect(Object.keys(model).sort()).toEqual(["at", "day", "highlights", "hours", "spans", "windows"]);
  });
});

describe("hourContaining", () => {
  it("finds the clock hour for an instant", () => {
    const { model, at, range } = scenario();
    const hours = model.hours(range);
    expect(hourContaining(hours, at(10.25))?.start).toBe(at(10));
    expect(hourContaining(hours, range.end)).toBeNull();
  });
});

describe("real data: The Battery, NY, 30 days from 2026-06-01", () => {
  // NOAA CO-OPS high/low predictions for station 8518750 with the backend's astronomy calculation.
  // The same hours were rated independently in Python while the method was proposed.
  const data = fixture as {
    tz: string;
    start: LocalDate;
    days: number;
    events: { time: string; type: "high" | "low"; heightM: number }[];
    astronomy: AstronomyData;
  };
  const model = buildActivityModel({
    tides: { events: data.events.map((e) => ({ ...e, heightM: 0 })) },
    astronomy: data.astronomy,
    timeZone: data.tz,
  });
  const days = Array.from({ length: data.days }, (_, i) => {
    const [start, end] = localDayRange(addDays(data.start, i), data.tz);
    return model.day({ start, end });
  });

  it("rates every hour, with Peak the rarest level", () => {
    const counts = [0, 0, 0, 0];
    for (const d of days) for (const h of d.hours) if (h.reading.available) counts[h.reading.level - 1]++;
    expect(counts).toEqual([172, 346, 180, 22]);
    expect(days.every((d) => d.missing.length === 0)).toBe(true);
  });

  it("rates days High or Peak, with a best window every day", () => {
    const levels = [0, 0, 0, 0];
    for (const d of days) levels[(d.level ?? 1) - 1]++;
    expect(levels).toEqual([0, 0, 27, 3]);
    expect(days.every((d) => d.windows.length > 0)).toBe(true);
  });
});

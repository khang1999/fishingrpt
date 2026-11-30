import * as Astronomy from "astronomy-engine";

import { addDays, localDateOf, localDayRange, toInstant } from "@/lib/format/time";
import type {
  AstronomyData,
  Coordinates,
  DailyAstronomy,
  LocalDate,
  MoonPhaseName,
  SolunarEvent,
  SolunarPeriod,
} from "@/lib/types";

import { round } from "./rng";

const MINUTE_MS = 60_000;
const MAJOR_HALF_MS = 60 * MINUTE_MS;
const MINOR_HALF_MS = 30 * MINUTE_MS;

function within(time: Astronomy.AstroTime | null, endMs: number): number | null {
  if (!time) return null;
  const ms = time.date.getTime();
  return ms < endMs ? ms : null;
}

/** Every occurrence of a moon event in [startMs, endMs). */
function moonEvents(
  observer: Astronomy.Observer,
  startMs: number,
  endMs: number,
  search: (from: Date) => Astronomy.AstroTime | null,
): number[] {
  const out: number[] = [];
  let from = startMs;
  while (from < endMs) {
    const ms = within(search(new Date(from)), endMs);
    if (ms === null) break;
    out.push(ms);
    from = ms + 60 * MINUTE_MS;
  }
  return out;
}

export function phaseName(angle: number): MoonPhaseName {
  const names: MoonPhaseName[] = [
    "new-moon",
    "waxing-crescent",
    "first-quarter",
    "waxing-gibbous",
    "full-moon",
    "waning-gibbous",
    "last-quarter",
    "waning-crescent",
  ];
  return names[Math.round((((angle % 360) + 360) % 360) / 45) % 8];
}

export function buildAstronomy(
  coordinates: Coordinates,
  timeZone: string,
  startDate: LocalDate,
  days: number,
): AstronomyData {
  const observer = new Astronomy.Observer(coordinates.lat, coordinates.lon, 0);
  const [rangeStart] = localDayRange(startDate, timeZone);
  const [, rangeEnd] = localDayRange(addDays(startDate, days - 1), timeZone);
  const Moon = Astronomy.Body.Moon;
  const Sun = Astronomy.Body.Sun;

  const moon: Record<SolunarEvent, number[]> = {
    moonrise: moonEvents(observer, rangeStart, rangeEnd, (d) => Astronomy.SearchRiseSet(Moon, observer, +1, d, 2)),
    moonset: moonEvents(observer, rangeStart, rangeEnd, (d) => Astronomy.SearchRiseSet(Moon, observer, -1, d, 2)),
    "moon-transit": moonEvents(observer, rangeStart, rangeEnd, (d) => Astronomy.SearchHourAngle(Moon, observer, 0, d).time),
    "moon-opposite-transit": moonEvents(observer, rangeStart, rangeEnd, (d) => Astronomy.SearchHourAngle(Moon, observer, 12, d).time),
  };

  const firstInDay = (list: number[], date: LocalDate) => {
    const ms = list.find((t) => localDateOf(t, timeZone) === date);
    return ms === undefined ? null : toInstant(ms);
  };

  const daysOut: DailyAstronomy[] = [];
  for (let i = 0; i < days; i++) {
    const date = addDays(startDate, i);
    const [dayStart, dayEnd] = localDayRange(date, timeZone);
    const from = new Date(dayStart);
    const sunEvent = (t: Astronomy.AstroTime | null) => {
      const ms = within(t, dayEnd);
      return ms === null ? null : toInstant(ms);
    };
    const noon = new Date((dayStart + dayEnd) / 2);
    const angle = Astronomy.MoonPhase(noon);

    daysOut.push({
      date,
      firstLight: sunEvent(Astronomy.SearchAltitude(Sun, observer, +1, from, 1, -6)),
      sunrise: sunEvent(Astronomy.SearchRiseSet(Sun, observer, +1, from, 1)),
      sunset: sunEvent(Astronomy.SearchRiseSet(Sun, observer, -1, from, 1)),
      lastLight: sunEvent(Astronomy.SearchAltitude(Sun, observer, -1, from, 1, -6)),
      moonrise: firstInDay(moon.moonrise, date),
      moonset: firstInDay(moon.moonset, date),
      moonTransit: firstInDay(moon["moon-transit"], date),
      moonOppositeTransit: firstInDay(moon["moon-opposite-transit"], date),
      moonPhaseAngle: round(angle, 1),
      moonPhase: phaseName(angle),
      moonIllumination: round(Astronomy.Illumination(Moon, noon).phase_fraction, 3),
    });
  }

  const solunar: SolunarPeriod[] = (Object.keys(moon) as SolunarEvent[])
    .flatMap((event) =>
      moon[event].map((ms): SolunarPeriod => {
        const major = event === "moon-transit" || event === "moon-opposite-transit";
        const half = major ? MAJOR_HALF_MS : MINOR_HALF_MS;
        return {
          type: major ? "major" : "minor",
          start: toInstant(ms - half),
          end: toInstant(ms + half),
          event,
          eventTime: toInstant(ms),
        };
      }),
    )
    .sort((a, b) => a.start.localeCompare(b.start));

  return { days: daysOut, solunar };
}

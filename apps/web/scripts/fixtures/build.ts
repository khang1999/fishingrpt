import type { SpotFixture } from "@/lib/api/fixture";
import { addDays, localDayRange, toInstant } from "@/lib/format/time";
import type { DataSource, Spot } from "@/lib/types";

import { buildAstronomy } from "./astronomy";
import { BASE_DATE, PADDED_DAYS, SPOT_FIXTURES } from "./config";
import { deriveConfig } from "./derive";
import { createRng } from "./rng";
import { buildTides } from "./tide";
import { buildWater, stationSource } from "./water";
import { buildWeather } from "./weather";

const WEATHER_SOURCE: DataSource = {
  provider: "National Weather Service",
  stationId: null,
  stationName: "Forecast grid point",
  kind: "forecast",
  isNearbyStation: false,
  distanceKm: null,
};

const ASTRONOMY_SOURCE: DataSource = {
  provider: "Astronomical calculation",
  stationId: null,
  stationName: null,
  kind: "calculated",
  isNearbyStation: false,
  distanceKm: null,
};

export function buildFixture(spot: Spot): SpotFixture {
  // Hand-tuned for the original places; derived for every other place in the catalog
  const config = SPOT_FIXTURES[spot.id] ?? deriveConfig(spot);

  const startDate = addDays(BASE_DATE, -1);
  const [rangeStart] = localDayRange(startDate, spot.timezone);
  const [, rangeEnd] = localDayRange(addDays(startDate, PADDED_DAYS - 1), spot.timezone);
  const [baseStart] = localDayRange(BASE_DATE, spot.timezone);
  // The fixture's "now" is mid-morning on the first forecast day
  const observedAtMs = baseStart + 9.5 * 3_600_000;

  return {
    spotId: spot.id,
    timezone: spot.timezone,
    baseDate: BASE_DATE,
    startDate,
    days: PADDED_DAYS,
    observedAt: toInstant(observedAtMs),
    tides: {
      source: stationSource("NOAA CO-OPS", config.tideStation, spot.coordinates, "predicted"),
      data: buildTides(config.tide, rangeStart, rangeEnd),
    },
    astronomy: {
      source: ASTRONOMY_SOURCE,
      data: buildAstronomy(spot.coordinates, spot.timezone, startDate, PADDED_DAYS),
    },
    weather: {
      source: WEATHER_SOURCE,
      data: buildWeather(config.climate, spot.timezone, startDate, PADDED_DAYS, createRng(`weather:${spot.id}`)),
    },
    water: config.water
      ? {
          data: buildWater(
            config.water,
            spot.coordinates,
            config.climate,
            config.tide,
            observedAtMs,
            rangeStart,
            rangeEnd,
            createRng(`water:${spot.id}`),
          ),
        }
      : { unavailable: "No water monitoring station reports for this location." },
  };
}

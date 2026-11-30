import { toInstant } from "@/lib/format/time";
import { distanceKm } from "@/lib/geo";
import type { Coordinates, DataSource, MeasurementKind, WaterData } from "@/lib/types";

import type { Climate, Station, TideModel, WaterConfig } from "./config";
import { STATIONS } from "./config";
import { buildCurrentEvents } from "./tide";
import { round, type Rng } from "./rng";

const HOUR_MS = 3_600_000;
/** A station within this distance counts as at the fishing location. */
const AT_LOCATION_KM = 1;

export function stationSource(
  provider: string,
  station: Station,
  spot: Coordinates,
  kind: MeasurementKind,
): DataSource {
  if (station === STATIONS.nearshoreModel) {
    return { provider, stationId: null, stationName: station.name, kind, isNearbyStation: false, distanceKm: null };
  }
  const km = distanceKm(spot, station.coordinates);
  return {
    provider,
    stationId: station.id,
    stationName: station.name,
    kind,
    isNearbyStation: km > AT_LOCATION_KM,
    distanceKm: round(km, 1),
  };
}

export function buildWater(
  config: WaterConfig,
  spot: Coordinates,
  climate: Climate,
  tide: TideModel,
  observedAtMs: number,
  rangeStartMs: number,
  rangeEndMs: number,
  rng: Rng,
): WaterData {
  const latestMs = observedAtMs - 6 * 60_000;

  let temperature: WaterData["temperature"] = null;
  if (config.temperature) {
    const recent = [];
    for (let i = 24; i >= 0; i--) {
      const ms = latestMs - i * HOUR_MS;
      const cooling = 0.3 * (i / 24);
      const diurnal = 0.25 * Math.cos(((ms / HOUR_MS - 20) / 24) * 2 * Math.PI);
      recent.push({ time: toInstant(ms), valueC: round(climate.waterC + cooling + diurnal + 0.05 * rng.normal(), 1) });
    }
    const last = recent[recent.length - 1];
    temperature = {
      latest: {
        value: last.valueC,
        time: last.time,
        source: stationSource(config.temperature.id.startsWith("DEMO-B") ? "NOAA NDBC" : "NOAA CO-OPS", config.temperature, spot, "observed"),
      },
      recent,
    };
  }

  const waves: WaterData["waves"] = config.waves
    ? {
        value: {
          heightM: round(config.waves.heightM * (0.85 + 0.3 * rng.next()), 1),
          periodS: Math.round(config.waves.periodS + rng.range(-1, 1)),
          fromDeg: config.waves.fromDeg,
        },
        time: toInstant(latestMs),
        source: stationSource(
          config.waves.kind === "observed" ? "NOAA NDBC" : "National Weather Service",
          config.waves.station,
          spot,
          config.waves.kind,
        ),
      }
    : null;

  const currents: WaterData["currents"] = config.currents
    ? {
        source: stationSource("NOAA CO-OPS", config.currents.station, spot, "predicted"),
        events: buildCurrentEvents(tide, config.currents, rangeStartMs, rangeEndMs),
      }
    : null;

  const salinityPsu: WaterData["salinityPsu"] = config.salinity
    ? {
        value: round(config.salinity.psu + 0.3 * rng.normal(), 1),
        time: toInstant(latestMs),
        source: stationSource("NOAA CO-OPS", config.salinity.station, spot, "observed"),
      }
    : null;

  return { temperature, currents, waves, salinityPsu };
}

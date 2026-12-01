import stationsData from "@/lib/catalog/generated/stations.json";
import type { Spot } from "@/lib/types";

import { createRng } from "./rng";
import type { Climate, SpotFixtureConfig, Station, TideModel, WaterConfig } from "./config";

/**
 * Demonstration configs for places that have no hand-tuned one, so adding a place to
 * data/catalog/curated.json needs no fixture work. Which datasets exist comes from the same
 * station matching the API uses; the numbers are plausible for the coast, not measurements.
 */

type Matched = { id: string; name: string; distanceKm: number } | { unavailable: string } | undefined;
const stations = stationsData as Record<string, Record<string, Matched>>;

interface Region {
  tide: Omit<TideModel, "semidiurnalPhase" | "diurnalPhase">;
  climate: Omit<Climate, "onshoreFromDeg">;
}

const MID_ATLANTIC: Region = {
  tide: { m2: 0.42, s2: 0.08, n2: 0.1, k1: 0.07, o1: 0.05 },
  climate: { meanC: 10, diurnalRangeC: 7, windBaseMs: 5.5, waterC: 13 },
};
const NORTHEAST: Region = {
  tide: { m2: 0.7, s2: 0.12, n2: 0.15, k1: 0.07, o1: 0.05 },
  climate: { meanC: 7, diurnalRangeC: 6, windBaseMs: 6.5, waterC: 10 },
};
const SOUTH_ATLANTIC: Region = {
  tide: { m2: 0.8, s2: 0.12, n2: 0.16, k1: 0.08, o1: 0.06 },
  climate: { meanC: 16, diurnalRangeC: 7, windBaseMs: 5, waterC: 18 },
};
const FLORIDA: Region = {
  tide: { m2: 0.25, s2: 0.04, n2: 0.05, k1: 0.1, o1: 0.09 },
  climate: { meanC: 23, diurnalRangeC: 5, windBaseMs: 5.5, waterC: 25 },
};
const GULF: Region = {
  tide: { m2: 0.08, s2: 0.02, n2: 0.02, k1: 0.16, o1: 0.15 },
  climate: { meanC: 18, diurnalRangeC: 7, windBaseMs: 5.5, waterC: 19 },
};
const PACIFIC: Region = {
  tide: { m2: 0.55, s2: 0.2, n2: 0.12, k1: 0.35, o1: 0.22 },
  climate: { meanC: 13, diurnalRangeC: 8, windBaseMs: 4.5, waterC: 14 },
};
const ALASKA_HAWAII: Region = {
  tide: { m2: 0.3, s2: 0.1, n2: 0.07, k1: 0.2, o1: 0.12 },
  climate: { meanC: 8, diurnalRangeC: 5, windBaseMs: 6, waterC: 10 },
};

const REGIONS: Record<string, Region> = {
  VA: MID_ATLANTIC, MD: MID_ATLANTIC, DE: MID_ATLANTIC, NJ: MID_ATLANTIC, PA: MID_ATLANTIC,
  DC: MID_ATLANTIC, NC: MID_ATLANTIC,
  NY: NORTHEAST, CT: NORTHEAST, RI: NORTHEAST, MA: NORTHEAST, NH: NORTHEAST, ME: NORTHEAST,
  SC: SOUTH_ATLANTIC, GA: SOUTH_ATLANTIC, FL: FLORIDA,
  AL: GULF, MS: GULF, LA: GULF, TX: GULF,
  CA: PACIFIC, OR: PACIFIC, WA: PACIFIC,
  HI: ALASKA_HAWAII, AK: ALASKA_HAWAII,
}; // prettier-ignore

function demoStation(tag: string, spot: Spot, name: string, km: number): Station {
  return {
    id: `DEMO-${tag}`,
    name,
    coordinates: { lat: spot.coordinates.lat + km / 111, lon: spot.coordinates.lon },
  };
}

export function deriveConfig(spot: Spot): SpotFixtureConfig {
  const region = REGIONS[spot.stateCode] ?? MID_ATLANTIC;
  const rng = createRng(`derive:${spot.id}`);
  const matched = stations[spot.id] ?? {};
  const found = (k: string) => {
    const m = matched[k];
    return m && "id" in m ? m : null;
  };

  const tides = found("tides");
  const temperature = found("waterTemperature");
  const waves = found("waves");
  const currents = found("currents");

  const water: WaterConfig = {};
  if (temperature) water.temperature = demoStation(`W-${spot.id}`, spot, temperature.name, temperature.distanceKm);
  if (waves) {
    water.waves = {
      station: demoStation(`B-${spot.id}`, spot, waves.name, waves.distanceKm),
      kind: "observed",
      heightM: 0.8 + rng.next() * 0.6,
      periodS: 7 + rng.next() * 3,
      fromDeg: 80 + rng.next() * 40,
    };
  }
  if (currents) {
    water.currents = {
      station: demoStation(`C-${spot.id}`, spot, currents.name, currents.distanceKm),
      floodToDeg: rng.next() * 360,
      maxMs: 0.7 + rng.next() * 0.8,
      lagMinutes: 40 + Math.round(rng.next() * 40),
    };
  }
  const hasWater = Boolean(water.temperature || water.waves || water.currents);

  return {
    tideStation: demoStation(`T-${spot.id}`, spot, tides?.name ?? spot.name, tides?.distanceKm ?? 0),
    tide: { ...region.tide, semidiurnalPhase: rng.next() * 360, diurnalPhase: rng.next() * 360 },
    climate: { ...region.climate, onshoreFromDeg: Math.round(rng.next() * 360) },
    water: hasWater ? water : null,
  };
}

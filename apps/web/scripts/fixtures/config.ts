import type { Coordinates } from "@/lib/types";

/**
 * Inputs for the demonstration dataset. Everything here is illustrative:
 * station identifiers use a DEMO- prefix so they are never mistaken for
 * real NOAA or NDBC stations.
 */

/** First calendar day of the generated week; the mock adapter shifts it to today. */
export const BASE_DATE = "2026-11-30";
/** Generated days, including one day of padding on each side for date shifting. */
export const PADDED_DAYS = 9;

export interface Station {
  id: string;
  name: string;
  coordinates: Coordinates;
}

function station(id: string, name: string, lat: number, lon: number): Station {
  return { id: `DEMO-${id}`, name, coordinates: { lat, lon } };
}

export const STATIONS = {
  rudee: station("T101", "Rudee Inlet", 36.8306, -75.969),
  lynnhaven: station("T102", "Lynnhaven Inlet", 36.906, -76.092),
  cbbt: station("T103", "Chesapeake Bay Bridge-Tunnel", 36.9667, -76.1139),
  ocInlet: station("T104", "Ocean City Inlet", 38.3243, -75.086),
  oregon: station("T105", "Oregon Inlet Marina", 35.7953, -75.549),
  hatteras: station("T106", "Hatteras", 35.2086, -75.7042),
  keyWest: station("T107", "Key West", 24.5551, -81.8079),
  sanLuis: station("T108", "San Luis Pass", 29.083, -95.119),
  montauk: station("T109", "Montauk", 41.0483, -71.9594),
  quivira: station("T110", "Mission Bay, Quivira Basin", 32.7636, -117.2311),
  vbBuoy: station("B201", "Virginia Beach offshore buoy", 36.915, -75.722),
  ocBuoy: station("B202", "Ocean City offshore buoy", 38.46, -74.7),
  oregonBuoy: station("B203", "Oregon Inlet offshore buoy", 35.75, -75.33),
  montaukBuoy: station("B204", "Montauk Point buoy", 40.97, -71.73),
  galvestonEntrance: station("T111", "Galveston Bay Entrance", 29.357, -94.725),
  scripps: station("T112", "Scripps Pier", 32.867, -117.257),
  lynnhavenCurrent: station("C301", "Lynnhaven Inlet bridge", 36.9038, -76.0905),
  cbbtCurrent: station("C302", "Chesapeake Channel", 36.9815, -76.0545),
  ocCurrent: station("C303", "Ocean City Inlet channel", 38.3255, -75.0905),
  oregonCurrent: station("C304", "Oregon Inlet channel", 35.7735, -75.5335),
  keyWestCurrent: station("C305", "Key West Main Ship Channel", 24.538, -81.81),
  montaukCurrent: station("C306", "Montauk Harbor entrance", 41.0775, -71.9395),
  nearshoreModel: station("M401", "Nearshore wave model", 0, 0),
} satisfies Record<string, Station>;

/** Harmonic constituent amplitudes in meters and phase lags in degrees. */
export interface TideModel {
  m2: number;
  s2: number;
  n2: number;
  k1: number;
  o1: number;
  /** Phase lag of the semidiurnal group. */
  semidiurnalPhase: number;
  /** Phase lag of the diurnal group. */
  diurnalPhase: number;
}

export interface Climate {
  meanC: number;
  diurnalRangeC: number;
  windBaseMs: number;
  /** Direction of the open water, for the afternoon sea breeze. */
  onshoreFromDeg: number;
  waterC: number;
}

export interface WaterConfig {
  temperature?: Station;
  waves?: { station: Station; kind: "observed" | "forecast"; heightM: number; periodS: number; fromDeg: number | null };
  currents?: { station: Station; floodToDeg: number; maxMs: number; lagMinutes: number };
  salinity?: { station: Station; psu: number };
}

export interface SpotFixtureConfig {
  tideStation: Station;
  tide: TideModel;
  climate: Climate;
  /** null: no water measurements exist for this spot. */
  water: WaterConfig | null;
}

const MID_ATLANTIC: Omit<Climate, "onshoreFromDeg"> = {
  meanC: 9,
  diurnalRangeC: 7,
  windBaseMs: 5.5,
  waterC: 12.5,
};

const S = STATIONS;

export const SPOT_FIXTURES: Record<string, SpotFixtureConfig> = {
  "rudee-inlet": {
    tideStation: S.rudee,
    tide: { m2: 0.46, s2: 0.08, n2: 0.1, k1: 0.07, o1: 0.05, semidiurnalPhase: 10, diurnalPhase: 180 },
    climate: { ...MID_ATLANTIC, onshoreFromDeg: 95 },
    water: {
      temperature: S.vbBuoy,
      waves: { station: S.vbBuoy, kind: "observed", heightM: 0.9, periodS: 8, fromDeg: 85 },
    },
  },
  "lynnhaven-inlet": {
    tideStation: S.lynnhaven,
    tide: { m2: 0.38, s2: 0.07, n2: 0.09, k1: 0.06, o1: 0.05, semidiurnalPhase: 45, diurnalPhase: 190 },
    climate: { ...MID_ATLANTIC, onshoreFromDeg: 0 },
    water: {
      temperature: S.cbbt,
      currents: { station: S.lynnhavenCurrent, floodToDeg: 185, maxMs: 1.1, lagMinutes: 70 },
      salinity: { station: S.cbbt, psu: 23.5 },
    },
  },
  "virginia-beach-oceanfront": {
    tideStation: S.rudee,
    tide: { m2: 0.46, s2: 0.08, n2: 0.1, k1: 0.07, o1: 0.05, semidiurnalPhase: 8, diurnalPhase: 180 },
    climate: { ...MID_ATLANTIC, onshoreFromDeg: 95 },
    water: {
      temperature: S.vbBuoy,
      waves: { station: S.vbBuoy, kind: "observed", heightM: 0.9, periodS: 8, fromDeg: 85 },
    },
  },
  "virginia-beach-fishing-pier": {
    tideStation: S.rudee,
    tide: { m2: 0.46, s2: 0.08, n2: 0.1, k1: 0.07, o1: 0.05, semidiurnalPhase: 9, diurnalPhase: 180 },
    climate: { ...MID_ATLANTIC, onshoreFromDeg: 95 },
    water: {
      temperature: S.vbBuoy,
      waves: { station: S.vbBuoy, kind: "observed", heightM: 0.9, periodS: 8, fromDeg: 85 },
    },
  },
  "sandbridge-beach": {
    tideStation: S.rudee,
    tide: { m2: 0.47, s2: 0.08, n2: 0.1, k1: 0.07, o1: 0.05, semidiurnalPhase: 4, diurnalPhase: 178 },
    climate: { ...MID_ATLANTIC, onshoreFromDeg: 100 },
    water: {
      temperature: S.vbBuoy,
      waves: { station: S.nearshoreModel, kind: "forecast", heightM: 1.0, periodS: 8, fromDeg: 95 },
    },
  },
  "chesapeake-bay-bridge-tunnel": {
    tideStation: S.cbbt,
    tide: { m2: 0.38, s2: 0.07, n2: 0.09, k1: 0.06, o1: 0.05, semidiurnalPhase: 30, diurnalPhase: 185 },
    climate: { ...MID_ATLANTIC, windBaseMs: 6.5, onshoreFromDeg: 90 },
    water: {
      temperature: S.cbbt,
      currents: { station: S.cbbtCurrent, floodToDeg: 300, maxMs: 1.0, lagMinutes: 60 },
      salinity: { station: S.cbbt, psu: 25.0 },
    },
  },
  "ocean-city-inlet": {
    tideStation: S.ocInlet,
    tide: { m2: 0.5, s2: 0.09, n2: 0.11, k1: 0.08, o1: 0.06, semidiurnalPhase: 355, diurnalPhase: 175 },
    climate: { ...MID_ATLANTIC, meanC: 7, waterC: 11, onshoreFromDeg: 100 },
    water: {
      temperature: S.ocInlet,
      waves: { station: S.ocBuoy, kind: "observed", heightM: 1.1, periodS: 9, fromDeg: 110 },
      currents: { station: S.ocCurrent, floodToDeg: 280, maxMs: 1.3, lagMinutes: 50 },
    },
  },
  "oregon-inlet": {
    tideStation: S.oregon,
    tide: { m2: 0.4, s2: 0.07, n2: 0.09, k1: 0.07, o1: 0.05, semidiurnalPhase: 350, diurnalPhase: 175 },
    climate: { ...MID_ATLANTIC, meanC: 11, waterC: 15, windBaseMs: 6.5, onshoreFromDeg: 90 },
    water: {
      temperature: S.oregon,
      waves: { station: S.oregonBuoy, kind: "observed", heightM: 1.3, periodS: 9, fromDeg: 80 },
      currents: { station: S.oregonCurrent, floodToDeg: 285, maxMs: 1.6, lagMinutes: 55 },
    },
  },
  "hatteras-inlet": {
    tideStation: S.hatteras,
    tide: { m2: 0.32, s2: 0.06, n2: 0.07, k1: 0.07, o1: 0.05, semidiurnalPhase: 340, diurnalPhase: 170 },
    climate: { ...MID_ATLANTIC, meanC: 12, waterC: 17, windBaseMs: 7, onshoreFromDeg: 160 },
    water: null,
  },
  "key-west-harbor": {
    tideStation: S.keyWest,
    tide: { m2: 0.18, s2: 0.03, n2: 0.04, k1: 0.1, o1: 0.09, semidiurnalPhase: 120, diurnalPhase: 60 },
    climate: { meanC: 24, diurnalRangeC: 4, windBaseMs: 6, onshoreFromDeg: 110, waterC: 25 },
    water: {
      temperature: S.keyWest,
      currents: { station: S.keyWestCurrent, floodToDeg: 20, maxMs: 0.8, lagMinutes: 40 },
      salinity: { station: S.keyWest, psu: 36.2 },
    },
  },
  "san-luis-pass": {
    tideStation: S.sanLuis,
    tide: { m2: 0.07, s2: 0.02, n2: 0.02, k1: 0.16, o1: 0.15, semidiurnalPhase: 200, diurnalPhase: 300 },
    climate: { meanC: 15, diurnalRangeC: 7, windBaseMs: 5, onshoreFromDeg: 150, waterC: 17 },
    water: { temperature: S.galvestonEntrance },
  },
  "montauk-harbor": {
    tideStation: S.montauk,
    tide: { m2: 0.3, s2: 0.06, n2: 0.07, k1: 0.06, o1: 0.05, semidiurnalPhase: 80, diurnalPhase: 190 },
    climate: { meanC: 6, diurnalRangeC: 5, windBaseMs: 7, onshoreFromDeg: 0, waterC: 10 },
    water: {
      temperature: S.montauk,
      waves: { station: S.montaukBuoy, kind: "observed", heightM: 1.2, periodS: 9, fromDeg: 120 },
      currents: { station: S.montaukCurrent, floodToDeg: 200, maxMs: 0.9, lagMinutes: 60 },
    },
  },
  "mission-bay": {
    tideStation: S.quivira,
    tide: { m2: 0.55, s2: 0.22, n2: 0.12, k1: 0.35, o1: 0.22, semidiurnalPhase: 150, diurnalPhase: 200 },
    climate: { meanC: 15, diurnalRangeC: 8, windBaseMs: 3, onshoreFromDeg: 270, waterC: 16 },
    water: {
      temperature: S.scripps,
      waves: { station: S.nearshoreModel, kind: "forecast", heightM: 0.8, periodS: 12, fromDeg: 280 },
    },
  },
};

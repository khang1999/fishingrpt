/**
 * Frontend forecast contract. The backend Pydantic models align to this shape.
 *
 * Conventions:
 * - Instants are ISO 8601 UTC strings ("2026-11-30T11:57:00Z"). They are always
 *   displayed in the location's timezone, never the browser's.
 * - Calendar days are LocalDate strings ("2026-11-30") in the location's timezone.
 * - Measurements use SI base units: meters, m/s, °C, hPa, fractions 0–1.
 * - A measurement a provider does not supply is null, never zero.
 */

export type Instant = string;
export type LocalDate = string;

export type MeasurementKind = "observed" | "forecast" | "predicted" | "calculated";

export interface DataSource {
  /** Short provider name, e.g. "NOAA CO-OPS". */
  provider: string;
  stationId: string | null;
  stationName: string | null;
  kind: MeasurementKind;
  /** True when the station is not at the selected fishing location. */
  isNearbyStation: boolean;
  distanceKm: number | null;
  /** How well the station is likely to represent the place; absent for calculated and grid data. */
  confidence?: "high" | "medium";
}

export interface DatasetMeta {
  fetchedAt: Instant;
  /** After this instant the dataset is stale but may still be shown with its age. */
  expiresAt: Instant;
  sources: DataSource[];
  isDemonstration: boolean;
}

export type DatasetResult<T> =
  | { status: "available"; meta: DatasetMeta; data: T }
  | { status: "stale"; meta: DatasetMeta; data: T }
  | { status: "unavailable"; reason: string };

/* ── Tides ─────────────────────────────────────────────────────────── */

export type TideEventType = "high" | "low";

export interface TideEvent {
  time: Instant;
  type: TideEventType;
  heightM: number;
}

/** Evenly sampled predicted water level. */
export interface TideCurve {
  start: Instant;
  intervalMinutes: number;
  heightsM: number[];
}

export interface TideData {
  datum: "MLLW";
  curve: TideCurve;
  events: TideEvent[];
}

/* ── Astronomy and solunar ─────────────────────────────────────────── */

export type MoonPhaseName =
  | "new-moon"
  | "waxing-crescent"
  | "first-quarter"
  | "waxing-gibbous"
  | "full-moon"
  | "waning-gibbous"
  | "last-quarter"
  | "waning-crescent";

export interface DailyAstronomy {
  date: LocalDate;
  /** Civil twilight begins (sun 6° below the horizon). */
  firstLight: Instant | null;
  sunrise: Instant | null;
  sunset: Instant | null;
  /** Civil twilight ends. */
  lastLight: Instant | null;
  /** Any moon event can be absent on a given calendar day. */
  moonrise: Instant | null;
  moonset: Instant | null;
  moonTransit: Instant | null;
  moonOppositeTransit: Instant | null;
  /** Ecliptic phase angle at local noon: 0 new, 90 first quarter, 180 full, 270 last quarter. */
  moonPhaseAngle: number;
  moonPhase: MoonPhaseName;
  /** Illuminated fraction of the disc at local noon, 0–1. */
  moonIllumination: number;
}

export type SolunarPeriodType = "major" | "minor";

export type SolunarEvent = "moon-transit" | "moon-opposite-transit" | "moonrise" | "moonset";

export interface SolunarPeriod {
  type: SolunarPeriodType;
  start: Instant;
  end: Instant;
  /** The moon event the period is centered on. */
  event: SolunarEvent;
  eventTime: Instant;
}

export interface AstronomyData {
  days: DailyAstronomy[];
  solunar: SolunarPeriod[];
}

/* ── Weather and wind ──────────────────────────────────────────────── */

export type WeatherCondition =
  | "clear"
  | "mostly-clear"
  | "partly-cloudy"
  | "mostly-cloudy"
  | "overcast"
  | "fog"
  | "drizzle"
  | "rain"
  | "heavy-rain"
  | "thunderstorm";

/** Where an hour's values come from. */
export type HourBasis = "observed" | "forecast";

/** The station report an observed hour was taken from. */
export interface HourObservation {
  stationId: string;
  /** When the station made the report that was used for the hour. */
  reportedAt: Instant;
}

/**
 * One clock hour of weather. `basis` says whether its values are a station's report or the
 * forecast; a null value is something that source did not supply (never zero), and nothing is
 * borrowed from the other source to fill it. Station reports carry no chance of precipitation and
 * often no gust or sky condition, so those are null on observed hours.
 */
export interface HourlyWeather {
  time: Instant;
  basis: HourBasis;
  /** Present on observed hours. */
  observation?: HourObservation;
  condition: WeatherCondition | null;
  temperatureC: number | null;
  feelsLikeC: number | null;
  /** Probability of precipitation, 0–1. Forecast hours only. */
  precipProbability: number | null;
  /** Sky cover, 0–1. */
  cloudCover: number | null;
  /** Relative humidity, 0–1. */
  humidity: number | null;
  pressureHpa: number | null;
  windSpeedMs: number | null;
  windGustMs: number | null;
  /** Direction the wind blows from, degrees clockwise from true north. */
  windFromDeg: number | null;
}

/**
 * Which hours a daily summary covers. "remaining" is the rest of the current day, from
 * the hour in progress; its highs, lows and maximums describe only those hours.
 */
export interface DayCoverage {
  kind: "full" | "remaining";
  hours: number;
  startsAt: Instant;
  endsAt: Instant;
  /** How many of `hours` are station reports; the rest are forecast. */
  observedHours: number;
}

/** Highs, lows and peak wind over only a day's observed hours, or only its forecast hours. */
export interface DaySlice {
  hours: number;
  highC: number | null;
  lowC: number | null;
  windSpeedMaxMs: number | null;
  windGustMaxMs: number | null;
}

/**
 * A day's summary. The top-level figures cover every hour in `coverage`, observed and forecast
 * together, each from only the hours that have it. `observed` and `forecast` break out each
 * source's own maximums.
 */
export interface DailyWeather {
  date: LocalDate;
  coverage: DayCoverage;
  /** "combined" mixes station reports with forecast hours, as today does once hours have elapsed. */
  basis: "observed" | "forecast" | "combined";
  observed?: DaySlice;
  forecast?: DaySlice;
  condition: WeatherCondition | null;
  highC: number;
  lowC: number;
  /** Forecast only: stations do not report a chance of rain. */
  precipProbabilityMax: number | null;
  windSpeedMaxMs: number;
  windGustMaxMs: number | null;
  /** Vector-mean direction the wind blows from over the day. */
  prevailingWindFromDeg: number | null;
}

/** How the station reports behind today's elapsed hours fared, so a missing stretch can say why. */
export interface ObservationStatus {
  status: "available" | "stale" | "unavailable";
  /** The reporting station; null when none was used. */
  source: DataSource | null;
  fetchedAt: Instant | null;
  latestReportAt: Instant | null;
  reason: string | null;
}

export interface WeatherData {
  hourly: HourlyWeather[];
  daily: DailyWeather[];
  observations: ObservationStatus;
}

/* ── Water conditions ──────────────────────────────────────────────── */

export interface Measured<T> {
  value: T;
  time: Instant;
  source: DataSource;
}

export interface WaterTemperature {
  latest: Measured<number>;
  /** Recent readings, oldest first, for the trend. */
  recent: { time: Instant; valueC: number }[];
}

export type CurrentEventType = "slack" | "max-flood" | "max-ebb";

export interface CurrentEvent {
  time: Instant;
  type: CurrentEventType;
  speedMs: number;
  /** Direction the current flows toward; null at slack. */
  directionToDeg: number | null;
}

export interface TidalCurrents {
  source: DataSource;
  events: CurrentEvent[];
}

export interface Waves {
  heightM: number;
  periodS: number;
  /** Direction the waves come from; null when not reported. */
  fromDeg: number | null;
}

export interface WaterData {
  temperature: WaterTemperature | null;
  currents: TidalCurrents | null;
  waves: Measured<Waves> | null;
  salinityPsu: Measured<number> | null;
}

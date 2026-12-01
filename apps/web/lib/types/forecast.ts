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

export interface HourlyWeather {
  time: Instant;
  condition: WeatherCondition;
  temperatureC: number;
  feelsLikeC: number | null;
  /** Probability of precipitation, 0–1. */
  precipProbability: number;
  /** Sky cover, 0–1. */
  cloudCover: number | null;
  /** Relative humidity, 0–1. */
  humidity: number | null;
  pressureHpa: number | null;
  windSpeedMs: number;
  windGustMs: number | null;
  /** Direction the wind blows from, degrees clockwise from true north. */
  windFromDeg: number;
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
}

export interface DailyWeather {
  date: LocalDate;
  coverage: DayCoverage;
  condition: WeatherCondition;
  highC: number;
  lowC: number;
  precipProbabilityMax: number;
  windSpeedMaxMs: number;
  windGustMaxMs: number | null;
  /** Vector-mean direction the wind blows from over the day. */
  prevailingWindFromDeg: number;
}

export interface WeatherData {
  hourly: HourlyWeather[];
  daily: DailyWeather[];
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

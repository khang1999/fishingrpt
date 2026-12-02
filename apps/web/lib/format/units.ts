export type WindUnit = "kn" | "mph" | "kmh" | "ms";
export type HeightUnit = "ft" | "m";
export type TemperatureUnit = "F" | "C";

export const WIND_UNIT_LABELS: Record<WindUnit, string> = {
  kn: "kn",
  mph: "mph",
  kmh: "km/h",
  ms: "m/s",
};

const MS_TO: Record<WindUnit, number> = {
  kn: 3600 / 1852,
  mph: 3600 / 1609.344,
  kmh: 3.6,
  ms: 1,
};

const FEET_PER_METER = 1 / 0.3048;
/** What a measurement a source did not supply is shown as. Never zero. */
export const DASH = "\u2014";

const MINUS = "\u2212";

function signed(value: string): string {
  return value.startsWith("-") ? MINUS + value.slice(1) : value;
}

export function convertWind(ms: number, unit: WindUnit): number {
  return ms * MS_TO[unit];
}

export function convertHeight(m: number, unit: HeightUnit): number {
  return unit === "ft" ? m * FEET_PER_METER : m;
}

export function convertTemperature(c: number, unit: TemperatureUnit): number {
  return unit === "F" ? (c * 9) / 5 + 32 : c;
}

/** Wind is shown in whole units, except m/s which keeps one decimal. */
export function formatWindValue(ms: number | null, unit: WindUnit): string {
  if (ms === null) return DASH;
  const v = convertWind(ms, unit);
  return unit === "ms" ? v.toFixed(1) : String(Math.round(v));
}

export function formatWind(ms: number | null, unit: WindUnit): string {
  if (ms === null) return DASH;
  return `${formatWindValue(ms, unit)} ${WIND_UNIT_LABELS[unit]}`;
}

export function formatHeightValue(m: number, unit: HeightUnit): string {
  const v = convertHeight(m, unit);
  // Avoid "−0.0" for values that round to zero
  const text = Math.abs(v) < 0.05 ? "0.0" : v.toFixed(1);
  return signed(text);
}

export function formatHeight(m: number, unit: HeightUnit): string {
  return `${formatHeightValue(m, unit)} ${unit}`;
}

export function formatTemperatureValue(c: number | null, unit: TemperatureUnit): string {
  if (c === null) return DASH;
  const v = Math.round(convertTemperature(c, unit));
  return signed(String(Object.is(v, -0) ? 0 : v));
}

export function formatTemperature(c: number | null, unit: TemperatureUnit): string {
  if (c === null) return DASH;
  return `${formatTemperatureValue(c, unit)}°${unit}`;
}

export function formatPercent(fraction: number | null): string {
  if (fraction === null) return DASH;
  return `${Math.round(fraction * 100)}%`;
}

export type PressureUnit = "hPa" | "inHg";

/** Pressure has no setting of its own; it follows the temperature system. */
export function pressureUnitFor(temperature: TemperatureUnit): PressureUnit {
  return temperature === "F" ? "inHg" : "hPa";
}

export function formatPressureValue(hpa: number | null, unit: PressureUnit): string {
  if (hpa === null) return DASH;
  return unit === "inHg" ? (hpa * 0.02953).toFixed(2) : String(Math.round(hpa));
}

export function formatPressure(hpa: number | null, unit: PressureUnit): string {
  if (hpa === null) return DASH;
  return `${formatPressureValue(hpa, unit)} ${unit}`;
}

/** Tidal currents are slow enough that one decimal matters. */
export function formatCurrentSpeed(ms: number, unit: WindUnit): string {
  return `${convertWind(ms, unit).toFixed(1)} ${WIND_UNIT_LABELS[unit]}`;
}

export type DistanceUnit = "mi" | "km";

export function formatDistance(km: number, unit: DistanceUnit): string {
  const v = unit === "mi" ? km / 1.609344 : km;
  return `${v < 10 ? v.toFixed(1) : Math.round(v)} ${unit}`;
}

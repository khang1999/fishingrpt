import type { TimeFormat } from "@/lib/format/time";
import type { HeightUnit, TemperatureUnit, WindUnit } from "@/lib/format/units";

export type Appearance = "light" | "dark";

export interface Preferences {
  windUnit: WindUnit;
  heightUnit: HeightUnit;
  temperatureUnit: TemperatureUnit;
  timeFormat: TimeFormat;
  /** Hours before and after each tide event. */
  tidalWindowHours: number;
}

export const DEFAULT_PREFERENCES: Preferences = {
  windUnit: "kn",
  heightUnit: "ft",
  temperatureUnit: "F",
  timeFormat: "12h",
  tidalWindowHours: 2,
};

export const TIDAL_WINDOW_PRESETS = [1, 2, 3] as const;
export const TIDAL_WINDOW_MIN = 0.5;
export const TIDAL_WINDOW_MAX = 4;
export const TIDAL_WINDOW_STEP = 0.5;

export const STORAGE_KEYS = {
  preferences: "fishingrpt:preferences",
  /** Plain string; read by the no-flash script in the root layout. */
  appearance: "fishingrpt:appearance",
  /** Plain string, "collapsed" or "expanded"; also read by the no-flash script. */
  sidebar: "fishingrpt:sidebar",
  favorites: "fishingrpt:favorites",
  recents: "fishingrpt:recents",
  lastViewed: "fishingrpt:last-viewed",
} as const;

export const MAX_RECENTS = 10;

function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

export function normalizeTidalWindow(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return DEFAULT_PREFERENCES.tidalWindowHours;
  const stepped = Math.round(value / TIDAL_WINDOW_STEP) * TIDAL_WINDOW_STEP;
  return Math.min(TIDAL_WINDOW_MAX, Math.max(TIDAL_WINDOW_MIN, stepped));
}

/** Accepts anything read from storage and returns valid preferences, field by field. */
export function parsePreferences(raw: unknown): Preferences {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const d = DEFAULT_PREFERENCES;
  return {
    windUnit: oneOf(r.windUnit, ["kn", "mph", "kmh", "ms"], d.windUnit),
    heightUnit: oneOf(r.heightUnit, ["ft", "m"], d.heightUnit),
    temperatureUnit: oneOf(r.temperatureUnit, ["F", "C"], d.temperatureUnit),
    timeFormat: oneOf(r.timeFormat, ["12h", "24h"], d.timeFormat),
    tidalWindowHours: normalizeTidalWindow(r.tidalWindowHours),
  };
}

export function parseAppearance(raw: unknown): Appearance {
  return raw === "dark" ? "dark" : "light";
}

/** Keeps known ids only, without duplicates, in their stored order. */
export function parseIdList(raw: unknown, isKnown: (id: string) => boolean, max = Infinity): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const id of raw) {
    if (typeof id === "string" && isKnown(id) && !out.includes(id)) out.push(id);
    if (out.length >= max) break;
  }
  return out;
}

/** Most recent first. */
export function pushRecent(list: readonly string[], id: string, max = MAX_RECENTS): string[] {
  return [id, ...list.filter((x) => x !== id)].slice(0, max);
}

export function toggleInList(list: readonly string[], id: string): string[] {
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
}

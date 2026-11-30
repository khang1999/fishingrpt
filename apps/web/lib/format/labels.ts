import type { MoonPhaseName, SolunarEvent, WeatherCondition } from "@/lib/types";

export const WEATHER_LABELS: Record<WeatherCondition, string> = {
  clear: "Clear",
  "mostly-clear": "Mostly clear",
  "partly-cloudy": "Partly cloudy",
  "mostly-cloudy": "Mostly cloudy",
  overcast: "Overcast",
  fog: "Fog",
  drizzle: "Drizzle",
  rain: "Rain",
  "heavy-rain": "Heavy rain",
  thunderstorm: "Thunderstorms",
};

export const SOLUNAR_EVENT_LABELS: Record<SolunarEvent, string> = {
  "moon-transit": "Moon overhead",
  "moon-opposite-transit": "Moon underfoot",
  moonrise: "Moonrise",
  moonset: "Moonset",
};

export const MOON_PHASE_LABELS: Record<MoonPhaseName, string> = {
  "new-moon": "New moon",
  "waxing-crescent": "Waxing crescent",
  "first-quarter": "First quarter",
  "waxing-gibbous": "Waxing gibbous",
  "full-moon": "Full moon",
  "waning-gibbous": "Waning gibbous",
  "last-quarter": "Last quarter",
  "waning-crescent": "Waning crescent",
};

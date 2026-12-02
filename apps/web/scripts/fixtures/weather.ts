import { meanDirection, normalizeDegrees } from "@/lib/format/direction";
import { addDays, localDayRange, toInstant, zonedParts } from "@/lib/format/time";
import type { DailyWeather, HourlyWeather, LocalDate, WeatherCondition, WeatherData } from "@/lib/types";

import type { Climate } from "./config";
import { clamp, round, type Rng } from "./rng";

const HOUR_MS = 3_600_000;

function feelsLike(tempC: number, windMs: number, humidity: number): number {
  const kmh = windMs * 3.6;
  if (tempC <= 10 && kmh > 4.8) {
    const v = kmh ** 0.16;
    return 13.12 + 0.6215 * tempC - 11.37 * v + 0.3965 * tempC * v;
  }
  if (tempC >= 27) {
    // Rothfusz heat index, computed in °F
    const t = (tempC * 9) / 5 + 32;
    const r = humidity * 100;
    const hi =
      -42.379 + 2.04901523 * t + 10.14333127 * r - 0.22475541 * t * r -
      0.00683783 * t * t - 0.05481717 * r * r + 0.00122874 * t * t * r +
      0.00085282 * t * r * r - 0.00000199 * t * t * r * r;
    return ((hi - 32) * 5) / 9;
  }
  return tempC;
}

function condition(
  cloud: number,
  precip: number,
  storm: number,
  tempC: number,
  humidity: number,
  windMs: number,
  localHour: number,
): WeatherCondition {
  if (precip >= 0.7) {
    if (storm > 0.9 && tempC > 16) return "thunderstorm";
    return storm > 0.93 ? "heavy-rain" : "rain";
  }
  if (precip >= 0.5) return "drizzle";
  if (humidity > 0.94 && windMs < 2.5 && localHour >= 4 && localHour <= 9) return "fog";
  if (cloud < 0.15) return "clear";
  if (cloud < 0.35) return "mostly-clear";
  if (cloud < 0.6) return "partly-cloudy";
  if (cloud < 0.85) return "mostly-cloudy";
  return "overcast";
}

/** Higher ranks dominate the daily summary condition. */
const SEVERITY: Record<WeatherCondition, number> = {
  clear: 0,
  "mostly-clear": 1,
  "partly-cloudy": 2,
  "mostly-cloudy": 3,
  overcast: 4,
  fog: 5,
  drizzle: 6,
  rain: 7,
  "heavy-rain": 8,
  thunderstorm: 9,
};

export function buildWeather(
  climate: Climate,
  timeZone: string,
  startDate: LocalDate,
  days: number,
  rng: Rng,
): WeatherData {
  const [startMs] = localDayRange(startDate, timeZone);
  const [, endMs] = localDayRange(addDays(startDate, days - 1), timeZone);

  // Two overlapping pressure cycles stand in for passing weather systems
  const p1 = rng.range(3.2, 4.2) * 24;
  const p2 = rng.range(5.5, 7) * 24;
  const ph1 = rng.range(0, Math.PI * 2);
  const ph2 = rng.range(0, Math.PI * 2);
  const synoptic = (h: number) => 0.7 * Math.sin((2 * Math.PI * h) / p1 + ph1) + 0.3 * Math.sin((2 * Math.PI * h) / p2 + ph2);
  const tendency = (h: number) => (synoptic(h + 3) - synoptic(h - 3)) / 6;

  let windNoise = 0;
  let dirNoise = 0;
  let cloudNoise = 0;
  const hourly: HourlyWeather[] = [];

  for (let ms = startMs; ms < endMs; ms += HOUR_MS) {
    const h = (ms - startMs) / HOUR_MS;
    const local = zonedParts(ms, timeZone).hour;
    const s = synoptic(h);
    const trend = clamp(tendency(h) * 25, -1, 1);
    const storm = clamp(-s, 0, 1) * (trend < 0.2 ? 1 : 0.6);

    windNoise = 0.8 * windNoise + 0.2 * rng.normal();
    dirNoise = 0.85 * dirNoise + 0.15 * rng.normal();
    cloudNoise = 0.8 * cloudNoise + 0.2 * rng.normal();

    // Falling pressure: southwesterly flow ahead of a front. Rising: northwesterly behind it.
    let fromDeg = 250 + 70 * trend + 25 * dirNoise;
    const seaBreeze = local >= 11 && local <= 18 && storm < 0.4 ? Math.sin(((local - 11) / 7) * Math.PI) : 0;
    fromDeg = meanDirection([fromDeg, climate.onshoreFromDeg], [1, seaBreeze * 0.8]);

    const diurnalWind = 1 + 0.15 * Math.sin(((local - 9) / 24) * 2 * Math.PI);
    const speed = clamp(
      climate.windBaseMs * (0.65 + 0.75 * storm + 0.35 * Math.abs(trend)) * diurnalWind + 1.1 * windNoise,
      0.5,
      20,
    );
    const gust = speed * (1.25 + 0.2 * rng.next()) + 0.8;

    const cloud = clamp(0.2 + 0.75 * storm + 0.15 * cloudNoise - (trend > 0.4 ? 0.2 : 0), 0, 1);
    const precip = clamp(Math.round(((storm - 0.3) * 1.5 + 0.08 * cloudNoise) * 20) / 20, 0, 0.95);
    const diurnalTemp = 0.5 * climate.diurnalRangeC * (1 - 0.5 * cloud) * Math.cos(((local - 15) / 24) * 2 * Math.PI);
    const temp = climate.meanC + diurnalTemp - 2.5 * trend + 0.4 * rng.normal();
    const humidity = clamp(0.62 + 0.28 * cloud - 0.12 * (diurnalTemp / climate.diurnalRangeC) + 0.05 * rng.normal(), 0.3, 0.99);
    const pressure = 1015 + 10 * s + 0.4 * rng.normal();

    hourly.push({
      time: toInstant(ms),
      basis: "forecast",
      condition: condition(cloud, precip, storm, temp, humidity, speed, local),
      temperatureC: round(temp, 1),
      feelsLikeC: round(feelsLike(temp, speed, humidity), 1),
      precipProbability: round(precip, 2),
      cloudCover: round(cloud, 2),
      humidity: round(humidity, 2),
      pressureHpa: round(pressure, 1),
      windSpeedMs: round(speed, 2),
      windGustMs: round(gust, 2),
      windFromDeg: normalizeDegrees(Math.round(fromDeg)),
    });
  }

  const daily: DailyWeather[] = [];
  for (let i = 0; i < days; i++) {
    const date = addDays(startDate, i);
    const [dayStart, dayEnd] = localDayRange(date, timeZone);
    const hours = hourly.filter((w) => {
      const t = Date.parse(w.time);
      return t >= dayStart && t < dayEnd;
    });
    const dominant = hours.reduce((worst, w) =>
      SEVERITY[w.condition!] > SEVERITY[worst.condition!] ? w : worst,
    );
    daily.push({
      date,
      coverage: {
        kind: "full",
        hours: hours.length,
        startsAt: toInstant(dayStart),
        endsAt: toInstant(dayEnd),
        observedHours: 0,
      },
      basis: "forecast",
      condition: dominant.condition,
      highC: round(Math.max(...hours.map((w) => w.temperatureC!)), 1),
      lowC: round(Math.min(...hours.map((w) => w.temperatureC!)), 1),
      precipProbabilityMax: Math.max(...hours.map((w) => w.precipProbability!)),
      windSpeedMaxMs: round(Math.max(...hours.map((w) => w.windSpeedMs!)), 2),
      windGustMaxMs: round(Math.max(...hours.map((w) => w.windGustMs ?? 0)), 2),
      prevailingWindFromDeg: normalizeDegrees(
        Math.round(meanDirection(hours.map((w) => w.windFromDeg!), hours.map((w) => w.windSpeedMs!))),
      ),
    });
  }

  return {
    hourly,
    daily,
    observations: {
      status: "unavailable",
      source: null,
      fetchedAt: null,
      latestReportAt: null,
      reason: "Demonstration data has no station reports.",
    },
  };
}

# Data Sources & API Schema

## Overview

| Source | Data | Coverage | Update Frequency |
|--------|------|----------|------------------|
| **NOAA CO-OPS** | Tides (predictions & observations) | US coastal stations | Static predictions, real-time observations |
| **NWS (weather.gov)** | Weather forecasts, marine forecasts | US locations | Hourly updates |
| **Astronomical calculations** | Solunar periods, sun/moon times | Any coordinates | Computed on demand |

---

## NOAA CO-OPS Tides API

**Base URL:** `https://api.tidesandcurrents.noaa.gov/api/prod/datagetter`

### Tide Predictions Endpoint

```
GET /api/prod/datagetter
  ?product=predictions
  &station=8639348
  &begin_date=20261130
  &end_date=20261207
  &datum=MLLW
  &units=english
  &time_zone=lst_ldt
  &format=json
  &interval=hilo
```

| Parameter | Description |
|-----------|-------------|
| `station` | NOAA station ID (e.g., 8639348 = Rudee Inlet) |
| `begin_date` | YYYYMMDD |
| `end_date` | YYYYMMDD (max 31 days) |
| `datum` | MLLW (Mean Lower Low Water), MSL, etc. |
| `units` | english (feet) or metric (meters) |
| `time_zone` | lst_ldt (local with DST), gmt, lst |
| `interval` | hilo (highs/lows only) or h (hourly) or 6 (6-minute) |
| `format` | json, xml, csv |

### Tide Predictions Response (interval=hilo)

```json
{
  "predictions": [
    { "t": "2026-11-30 00:36", "v": "0.123", "type": "L" },
    { "t": "2026-11-30 06:48", "v": "2.891", "type": "H" },
    { "t": "2026-11-30 12:54", "v": "0.087", "type": "L" },
    { "t": "2026-11-30 19:12", "v": "2.743", "type": "H" }
  ]
}
```

| Field | Description |
|-------|-------------|
| `t` | Timestamp (local time) |
| `v` | Water level (feet or meters) |
| `type` | H = High, L = Low |

### Continuous Tide Data (interval=h)

```json
{
  "predictions": [
    { "t": "2026-11-30 00:00", "v": "0.456" },
    { "t": "2026-11-30 01:00", "v": "0.892" },
    { "t": "2026-11-30 02:00", "v": "1.567" }
  ]
}
```

### Tide Station Metadata

```
GET /api/prod/datagetter
  ?product=stations
  &format=json
```

```json
{
  "stations": [
    {
      "id": "8639348",
      "name": "Rudee Inlet, Virginia",
      "lat": 36.8317,
      "lng": -75.9683,
      "state": "VA",
      "timezone": "EST",
      "timezonecorr": -5
    }
  ]
}
```

### Virginia Beach Area Stations

| Station ID | Name | Type |
|------------|------|------|
| 8639348 | Rudee Inlet | Subordinate |
| 8638610 | Sewells Point | Harmonic (reference) |
| 8638863 | Chesapeake Bay Bridge Tunnel | Harmonic |
| 8631044 | Wachapreague | Harmonic |

---

## NWS Weather API

**Base URL:** `https://api.weather.gov`

### Point Metadata

```
GET /points/{lat},{lon}
GET /points/36.8317,-75.9683
```

```json
{
  "properties": {
    "gridId": "AKQ",
    "gridX": 93,
    "gridY": 83,
    "forecast": "https://api.weather.gov/gridpoints/AKQ/93,83/forecast",
    "forecastHourly": "https://api.weather.gov/gridpoints/AKQ/93,83/forecast/hourly",
    "forecastGridData": "https://api.weather.gov/gridpoints/AKQ/93,83",
    "observationStations": "https://api.weather.gov/gridpoints/AKQ/93,83/stations",
    "relativeLocation": {
      "properties": {
        "city": "Virginia Beach",
        "state": "VA"
      }
    },
    "timeZone": "America/New_York"
  }
}
```

### Hourly Forecast

```
GET /gridpoints/{office}/{gridX},{gridY}/forecast/hourly
GET /gridpoints/AKQ/93,83/forecast/hourly
```

```json
{
  "properties": {
    "periods": [
      {
        "number": 1,
        "startTime": "2026-11-30T13:00:00-05:00",
        "endTime": "2026-11-30T14:00:00-05:00",
        "isDaytime": true,
        "temperature": 58,
        "temperatureUnit": "F",
        "windSpeed": "15 mph",
        "windDirection": "SW",
        "shortForecast": "Partly Cloudy",
        "detailedForecast": "",
        "icon": "https://api.weather.gov/icons/land/day/sct"
      }
    ]
  }
}
```

| Field | Description |
|-------|-------------|
| `startTime` | ISO 8601 with timezone |
| `temperature` | Integer |
| `temperatureUnit` | F or C |
| `windSpeed` | "15 mph" or "10 to 15 mph" |
| `windDirection` | Cardinal (N, NE, E, etc.) |
| `shortForecast` | Brief description |
| `icon` | Weather icon URL |

### 7-Day Forecast

```
GET /gridpoints/{office}/{gridX},{gridY}/forecast
```

```json
{
  "properties": {
    "periods": [
      {
        "number": 1,
        "name": "Today",
        "startTime": "2026-11-30T06:00:00-05:00",
        "endTime": "2026-11-30T18:00:00-05:00",
        "isDaytime": true,
        "temperature": 62,
        "windSpeed": "10 to 15 mph",
        "windDirection": "SW",
        "shortForecast": "Mostly Sunny",
        "detailedForecast": "Mostly sunny, with a high near 62. Southwest wind 10 to 15 mph."
      },
      {
        "number": 2,
        "name": "Tonight",
        "startTime": "2026-11-30T18:00:00-05:00",
        "endTime": "2026-12-01T06:00:00-05:00",
        "isDaytime": false,
        "temperature": 48,
        "windSpeed": "5 to 10 mph",
        "windDirection": "W",
        "shortForecast": "Partly Cloudy",
        "detailedForecast": "Partly cloudy, with a low around 48."
      }
    ]
  }
}
```

### Marine Forecast Zones

For offshore/marine conditions:

```
GET /zones/forecast/{zoneId}/forecast
GET /zones/forecast/ANZ630/forecast  (Chesapeake Bay entrance)
```

Virginia Beach relevant zones:
- `ANZ630` - Chesapeake Bay Entrance
- `ANZ632` - Coastal Waters from Currituck Beach to Virginia Beach

---

## Solunar Calculations

Computed locally using astronomical algorithms (no external API required).

### Input

| Field | Example |
|-------|---------|
| `latitude` | 36.8317 |
| `longitude` | -75.9683 |
| `date` | 2026-11-30 |
| `timezone` | America/New_York |

### Output

```json
{
  "date": "2026-11-30",
  "moonPhase": {
    "phase": "waxing_gibbous",
    "illumination": 0.72,
    "age": 10.3
  },
  "sun": {
    "rise": "06:52",
    "set": "16:48",
    "transit": "11:50"
  },
  "moon": {
    "rise": "14:23",
    "set": "03:12",
    "transit": "21:47"
  },
  "majorPeriods": [
    { "start": "21:17", "end": "23:17", "type": "moon_transit" },
    { "start": "09:17", "end": "11:17", "type": "moon_underfoot" }
  ],
  "minorPeriods": [
    { "start": "13:53", "end": "14:53", "type": "moonrise" },
    { "start": "02:42", "end": "03:42", "type": "moonset" }
  ]
}
```

### Solunar Theory

| Period Type | Duration | Trigger |
|-------------|----------|---------|
| **Major** | ~2 hours | Moon overhead (transit) or underfoot |
| **Minor** | ~1 hour | Moonrise or moonset |

Moon phase affects period intensity:
- New moon / Full moon = strongest
- Quarter moons = moderate
- Crescent / Gibbous = weaker

---

## Data Constraints & Limitations

### NOAA Tides
- ✅ Predictions available indefinitely (harmonic analysis)
- ❌ Observations only available for past data
- ❌ Not all stations have predictions (some are observation-only)
- ⚠️ Subordinate stations derive times from reference stations

### NWS Weather
- ✅ 7-day forecast for any US location
- ✅ Hourly forecast (up to 156 hours)
- ⚠️ Wind speed is a string requiring parsing ("10 to 15 mph")
- ⚠️ Rate limits apply (User-Agent header required)
- ❌ No historical data

### Solunar
- ✅ Can calculate for any location/date
- ⚠️ Theory is traditional, not scientifically validated
- ⚠️ Local terrain (mountains) affects actual rise/set times

---

## Normalized Data Contract

### Location

```typescript
interface Location {
  id: string;              // "rudee-inlet"
  name: string;            // "Rudee Inlet"
  region: string;          // "Virginia Beach, VA"
  coordinates: {
    lat: number;           // 36.8317
    lon: number;           // -75.9683
  };
  timezone: string;        // "America/New_York"
  noaaStationId?: string;  // "8639348"
  nwsGridpoint?: {
    office: string;        // "AKQ"
    gridX: number;         // 93
    gridY: number;         // 83
  };
}
```

### Tide

```typescript
interface TideEvent {
  time: string;            // ISO 8601
  height: number;          // feet
  type: "high" | "low";
}

interface TideData {
  events: TideEvent[];
  continuous: Array<{
    time: string;
    height: number;
  }>;
  datum: string;           // "MLLW"
  stationId: string;
  fetchedAt: string;       // ISO 8601
}
```

### Weather

```typescript
interface HourlyWeather {
  time: string;            // ISO 8601
  temperature: number;     // °F
  windSpeed: number;       // mph (normalized from string)
  windGust?: number;       // mph
  windDirection: string;   // "SW"
  windDegrees: number;     // 225
  condition: string;       // "Partly Cloudy"
  precipProbability?: number;
  icon: string;
}

interface DailyForecast {
  date: string;            // YYYY-MM-DD
  highTemp: number;
  lowTemp: number;
  condition: string;
  precipProbability?: number;
}
```

### Solunar

```typescript
interface SolunarPeriod {
  start: string;           // ISO 8601
  end: string;
  type: "major" | "minor";
  trigger: "moon_transit" | "moon_underfoot" | "moonrise" | "moonset";
  rating: number;          // 1-5 based on moon phase
}

interface SolunarData {
  date: string;
  moonPhase: {
    name: string;
    illumination: number;  // 0-1
  };
  sun: { rise: string; set: string };
  moon: { rise: string; set: string };
  periods: SolunarPeriod[];
}
```

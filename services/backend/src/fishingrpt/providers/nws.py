"""National Weather Service gridpoint forecasts, converted to SI hourly and daily weather."""

import math
import re
from collections.abc import Iterable
from datetime import UTC, date, datetime, timedelta
from typing import Any, Literal
from zoneinfo import ZoneInfo

from fishingrpt.models import DailyWeather, DayCoverage, DaySlice, HourlyWeather
from fishingrpt.models.weather import WeatherCondition
from fishingrpt.providers.base import Provider, ProviderError

POINT = "https://api.weather.gov/points/{lat:.4f},{lon:.4f}"
GRIDPOINT = "https://api.weather.gov/gridpoints/{office}/{x},{y}"
GRID_STATIONS = "https://api.weather.gov/gridpoints/{office}/{x},{y}/stations"
OBSERVATIONS = "https://api.weather.gov/stations/{station}/observations"
HOUR = timedelta(hours=1)
INHG_TO_HPA = 33.8639
_DURATION = re.compile(r"P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?$")

# Coverage words NWS uses when precipitation is expected rather than merely possible
_LIKELY = {"likely", "definite", "numerous", "occasional", "periods", "widespread", "frequent"}
_WET = {
    "rain",
    "rain_showers",
    "drizzle",
    "freezing_rain",
    "freezing_drizzle",
    "snow",
    "snow_showers",
    "sleet",
}

SEVERITY: dict[WeatherCondition, int] = {
    "clear": 0,
    "mostly-clear": 1,
    "partly-cloudy": 2,
    "mostly-cloudy": 3,
    "overcast": 4,
    "fog": 5,
    "drizzle": 6,
    "rain": 7,
    "heavy-rain": 8,
    "thunderstorm": 9,
}


def _duration(text: str) -> timedelta:
    match = _DURATION.match(text)
    if not match:
        raise ValueError(f"unsupported duration {text}")
    days, hours, minutes = (int(g) if g else 0 for g in match.groups())
    return timedelta(days=days, hours=hours, minutes=minutes)


def expand_hourly(layer: dict[str, Any] | None) -> dict[datetime, Any]:
    """Each grid value covers "start/duration"; spread it over every hour it covers."""
    out: dict[datetime, Any] = {}
    for item in (layer or {}).get("values", []):
        start_text, duration_text = item["validTime"].split("/")
        start = datetime.fromisoformat(start_text).astimezone(UTC)
        for k in range(max(1, int(_duration(duration_text) / HOUR))):
            out[start + k * HOUR] = item["value"]
    return out


def condition_for(
    sky: float | None, pop: float, entries: Iterable[dict[str, Any]] | None
) -> WeatherCondition:
    kinds: set[str] = set()
    likely = pop >= 0.5
    heavy = False
    for entry in entries or []:
        if entry.get("weather"):
            kinds.add(entry["weather"])
            likely = likely or entry.get("coverage") in _LIKELY
            heavy = heavy or entry.get("intensity") == "heavy"
    if "thunderstorms" in kinds and (likely or pop >= 0.3):
        return "thunderstorm"
    wet = kinds & _WET
    if wet and likely:
        if heavy:
            return "heavy-rain"
        # The contract has no snow or sleet; they are reported as rain
        return "drizzle" if wet <= {"drizzle", "freezing_drizzle"} else "rain"
    if "fog" in kinds:
        return "fog"
    if sky is None:
        return "partly-cloudy"
    for limit, name in (
        (0.125, "clear"),
        (0.375, "mostly-clear"),
        (0.625, "partly-cloudy"),
        (0.875, "mostly-cloudy"),
    ):
        if sky < limit:
            return name  # type: ignore[return-value]
    return "overcast"


# ── Station observations ──────────────────────────────────────────────

# The observation feed marks each value with a quality-control level. X failed the checks, Q is
# questioned and B is bad; everything else (Z unchecked, C coarse pass, S screened, V verified)
# is usable.
_REJECTED_QC = {"X", "Q", "B"}
# Conversion to SI by unit code. A unit not listed is not guessed at: the value is dropped.
_TO_C = {"wmoUnit:degC": 1.0}
_TO_MS = {"wmoUnit:km_h-1": 1 / 3.6, "wmoUnit:m_s-1": 1.0}
_TO_HPA = {"wmoUnit:Pa": 0.01, "wmoUnit:hPa": 1.0}
# Sky cover each reported layer amount stands for, as a fraction of the sky
_SKY_COVER = {
    "CLR": 0.0,
    "SKC": 0.0,
    "FEW": 0.1875,
    "SCT": 0.4375,
    "BKN": 0.75,
    "OVC": 1.0,
    "VV": 1.0,
}
# Plausibility limits; a reading outside them is a sensor fault, not weather
_LIMITS = {"temperature": (-60.0, 60.0), "wind": (0.0, 90.0), "pressure": (850.0, 1090.0)}


def _quantity(
    raw: dict[str, Any] | None, factors: dict[str, float], limits: tuple[float, float]
) -> float | None:
    """A feed value in SI units, or None when absent, rejected or implausible."""
    if not raw or raw.get("value") is None or raw.get("qualityControl") in _REJECTED_QC:
        return None
    factor = factors.get(raw.get("unitCode", ""))
    if factor is None:
        return None
    value = float(raw["value"]) * factor
    return round(value, 2) if limits[0] <= value <= limits[1] else None


def condition_from_observation(
    present_weather: list[dict[str, Any]] | None, layers: list[dict[str, Any]] | None
) -> WeatherCondition | None:
    """What a station report says the sky and weather are doing, or None if nothing usable.

    Precipitation, thunder and fog come from the present-weather codes (those marked "in the
    vicinity" do not count: they are not at the station). Otherwise the condition is the cloudiest
    reported layer. A report with neither gives no condition; one is never guessed.
    """
    codes = [
        str(w.get("rawString") or "").upper()
        for w in present_weather or []
        if not str(w.get("rawString") or "").upper().lstrip("+-").startswith("VC")
    ]
    if any("TS" in c for c in codes):
        return "thunderstorm"
    wet = [
        c for c in codes if any(k in c for k in ("RA", "SH", "SN", "SG", "PL", "GR", "GS", "UP"))
    ]
    if wet:
        if any(c.startswith("+") for c in wet):
            return "heavy-rain"
        # The contract has no snow or sleet; as for the forecast, they are reported as rain
        return "rain"
    if any("DZ" in c for c in codes):
        return "drizzle"
    if any("FG" in c for c in codes):
        return "fog"
    covers = [_SKY_COVER[c["amount"]] for c in layers or [] if c.get("amount") in _SKY_COVER]
    if not covers:
        return None
    cover = max(covers)
    for limit, name in (
        (0.125, "clear"),
        (0.375, "mostly-clear"),
        (0.625, "partly-cloudy"),
        (0.875, "mostly-cloudy"),
    ):
        if cover < limit:
            return name  # type: ignore[return-value]
    return "overcast"


def sky_cover_from_layers(layers: list[dict[str, Any]] | None) -> float | None:
    covers = [_SKY_COVER[c["amount"]] for c in layers or [] if c.get("amount") in _SKY_COVER]
    return max(covers) if covers else None


def normalize_observations(payload: dict[str, Any]) -> list[dict[str, Any]]:
    """Station reports as JSON-ready dicts in SI units, oldest first.

    One dict per report that carries at least a temperature or a wind speed; the rest hold nothing
    a chart can use. Every value is None when the report did not give it, was flagged by the
    station's quality control, or fell outside plausible limits. Gusts are never derived: a report
    with no gust has none.
    """
    reports: list[dict[str, Any]] = []
    for feature in payload.get("features", []):
        p = feature.get("properties") or {}
        try:
            time = datetime.fromisoformat(p["timestamp"]).astimezone(UTC)
        except (KeyError, ValueError, TypeError):
            continue
        speed = _quantity(p.get("windSpeed"), _TO_MS, _LIMITS["wind"])
        gust = _quantity(p.get("windGust"), _TO_MS, _LIMITS["wind"])
        direction = _quantity(p.get("windDirection"), {"wmoUnit:degree_(angle)": 1.0}, (0.0, 360.0))
        humidity = _quantity(p.get("relativeHumidity"), {"wmoUnit:percent": 0.01}, (0.0, 1.0))
        report = {
            "time": time.isoformat(),
            "temperatureC": _quantity(p.get("temperature"), _TO_C, _LIMITS["temperature"]),
            "windSpeedMs": speed,
            # A gust below the sustained speed is not a gust
            "windGustMs": gust if gust is not None and (speed is None or gust >= speed) else None,
            # A calm wind has no direction, whatever the station's code for it says
            "windFromDeg": None if direction is None or speed == 0 else direction % 360,
            "condition": condition_from_observation(p.get("presentWeather"), p.get("cloudLayers")),
            "cloudCover": sky_cover_from_layers(p.get("cloudLayers")),
            "humidity": None if humidity is None else round(humidity, 2),
            "pressureHpa": _quantity(p.get("barometricPressure"), _TO_HPA, _LIMITS["pressure"]),
        }
        if report["temperatureC"] is None and report["windSpeedMs"] is None:
            continue
        reports.append(report)
    reports.sort(key=lambda r: r["time"])
    return reports


def hourly_from_grid(props: dict[str, Any], start: datetime, end: datetime) -> list[HourlyWeather]:
    temperature = expand_hourly(props.get("temperature"))
    apparent = expand_hourly(props.get("apparentTemperature"))
    sky = expand_hourly(props.get("skyCover"))
    humidity = expand_hourly(props.get("relativeHumidity"))
    wind = expand_hourly(props.get("windSpeed"))
    gust = expand_hourly(props.get("windGust"))
    direction = expand_hourly(props.get("windDirection"))
    pop = expand_hourly(props.get("probabilityOfPrecipitation"))
    weather = expand_hourly(props.get("weather"))
    pressure = expand_hourly(props.get("pressure"))

    def fraction(table: dict[datetime, Any], t: datetime) -> float | None:
        v = table.get(t)
        return None if v is None else round(v / 100, 2)

    def ms(table: dict[datetime, Any], t: datetime) -> float | None:
        v = table.get(t)
        return None if v is None else round(v / 3.6, 2)

    hours: list[HourlyWeather] = []
    t = start
    while t < end:
        speed = ms(wind, t)
        if temperature.get(t) is None or speed is None or direction.get(t) is None:
            t += HOUR
            continue
        precip = fraction(pop, t) or 0.0
        cover = fraction(sky, t)
        hpa = pressure.get(t)
        if hpa is not None and hpa < 50:  # the grid reports pressure in inches of mercury
            hpa *= INHG_TO_HPA
        hours.append(
            HourlyWeather(
                time=t,
                condition=condition_for(cover, precip, weather.get(t)),
                temperature_c=round(temperature[t], 1),
                feels_like_c=None if apparent.get(t) is None else round(apparent[t], 1),
                precip_probability=precip,
                cloud_cover=cover,
                humidity=fraction(humidity, t),
                pressure_hpa=None if hpa is None else round(hpa, 1),
                wind_speed_ms=speed,
                wind_gust_ms=ms(gust, t),
                wind_from_deg=float(direction[t]) % 360,
            )
        )
        t += HOUR
    return hours


def mean_direction(degrees: list[float], weights: list[float]) -> float:
    x = sum(math.sin(math.radians(d)) * w for d, w in zip(degrees, weights, strict=True))
    y = sum(math.cos(math.radians(d)) * w for d, w in zip(degrees, weights, strict=True))
    return round(math.degrees(math.atan2(x, y))) % 360


def _severity(condition: WeatherCondition) -> int:
    return SEVERITY[condition]


def _slice(hours: list[HourlyWeather]) -> DaySlice | None:
    """Highs, lows and peak wind from whichever of these hours have each value."""
    if not hours:
        return None
    temps = [h.temperature_c for h in hours if h.temperature_c is not None]
    winds = [h.wind_speed_ms for h in hours if h.wind_speed_ms is not None]
    gusts = [h.wind_gust_ms for h in hours if h.wind_gust_ms is not None]
    return DaySlice(
        hours=len(hours),
        high_c=max(temps) if temps else None,
        low_c=min(temps) if temps else None,
        wind_speed_max_ms=max(winds) if winds else None,
        wind_gust_max_ms=max(gusts) if gusts else None,
    )


def summarize_day(
    day: list[HourlyWeather], d: date, kind: Literal["full", "remaining"]
) -> DailyWeather:
    """One day from its hours, observed and forecast together.

    Each figure covers only the hours that have it, so a missing reading never pulls a maximum,
    minimum or the prevailing direction toward zero. Highs, lows and peak winds are also given
    separately for the observed hours and the forecast hours.
    """
    observed = [h for h in day if h.basis == "observed"]
    forecast = [h for h in day if h.basis == "forecast"]
    everything = _slice(day)
    assert everything is not None and everything.high_c is not None  # a day has temperatures
    assert everything.low_c is not None and everything.wind_speed_max_ms is not None
    conditions: list[WeatherCondition] = []
    for h in day:
        if h.condition is not None:
            conditions.append(h.condition)
    ranked = sorted(conditions, key=_severity)
    worst = ranked[-1] if ranked else None
    rain = [h.precip_probability for h in forecast if h.precip_probability is not None]
    steered = [h for h in day if h.wind_from_deg is not None and h.wind_speed_ms is not None]
    return DailyWeather(
        date=d.isoformat(),
        coverage=DayCoverage(
            kind=kind,
            hours=len(day),
            starts_at=min(h.time for h in day),
            ends_at=max(h.time for h in day) + HOUR,
            observed_hours=len(observed),
        ),
        basis="combined" if observed and forecast else "observed" if observed else "forecast",
        observed=_slice(observed),
        forecast=_slice(forecast),
        condition=worst,
        high_c=everything.high_c,
        low_c=everything.low_c,
        precip_probability_max=max(rain) if rain else None,
        wind_speed_max_ms=everything.wind_speed_max_ms,
        wind_gust_max_ms=everything.wind_gust_max_ms,
        prevailing_wind_from_deg=(
            mean_direction(
                [h.wind_from_deg for h in steered],  # type: ignore[misc]
                [h.wind_speed_ms for h in steered],  # type: ignore[misc]
            )
            if steered and sum(h.wind_speed_ms or 0 for h in steered) > 0
            else None
        ),
    )


def _usable(h: HourlyWeather) -> bool:
    return h.temperature_c is not None and h.wind_speed_ms is not None


def full_day_from_hourly(
    hours: list[HourlyWeather], timezone: str, d: date, min_hours: int = 18
) -> DailyWeather | None:
    """A full day needs most of its hours measured or forecast, or its figures would mislead."""
    tz = ZoneInfo(timezone)
    day = [h for h in hours if h.time.astimezone(tz).date() == d]
    return summarize_day(day, d, "full") if sum(map(_usable, day)) >= min_hours else None


def remaining_day_from_hourly(
    hours: list[HourlyWeather], timezone: str, d: date, now: datetime, min_hours: int = 3
) -> DailyWeather | None:
    """The forecast hours of `d` that are still ahead, for the day in progress.

    This is a different summary from a full day: it covers only the hours from the current
    one to the end of the local day, and says so in its coverage. Too few hours left, and
    there is nothing useful to summarize.
    """
    tz = ZoneInfo(timezone)
    day = [
        h
        for h in hours
        if h.basis == "forecast" and h.time.astimezone(tz).date() == d and h.time + HOUR > now
    ]
    return summarize_day(day, d, "remaining") if sum(map(_usable, day)) >= min_hours else None


def daily_from_hourly(
    hours: list[HourlyWeather], timezone: str, dates: list[date], now: datetime
) -> list[DailyWeather]:
    """Full-day summaries, plus a remaining-day summary for today when it has no full one."""
    today = now.astimezone(ZoneInfo(timezone)).date()
    days: list[DailyWeather] = []
    for d in dates:
        day = full_day_from_hourly(hours, timezone, d)
        if day is None and d == today:
            day = remaining_day_from_hourly(hours, timezone, d, now)
        if day is not None:
            days.append(day)
    return days


class NwsProvider(Provider):
    name = "National Weather Service"

    async def gridpoint(self, office: str, grid_x: int, grid_y: int) -> dict[str, Any]:
        response = await self._get(
            GRIDPOINT.format(office=office, x=grid_x, y=grid_y),
            headers={"Accept": "application/geo+json"},
        )
        props: dict[str, Any] = response.json()["properties"]
        return props

    async def stations(
        self, office: str, grid_x: int, grid_y: int, limit: int = 20
    ) -> list[dict[str, Any]]:
        """Observation stations near a forecast grid point, nearest first, as JSON-ready dicts."""
        response = await self._get(
            GRID_STATIONS.format(office=office, x=grid_x, y=grid_y),
            params={"limit": limit},
            headers={"Accept": "application/geo+json"},
        )
        out: list[dict[str, Any]] = []
        for feature in response.json().get("features", []):
            p = feature.get("properties") or {}
            lon, lat = (feature.get("geometry") or {}).get("coordinates", (None, None))[:2]
            elevation = (p.get("elevation") or {}).get("value")
            if not p.get("stationIdentifier") or lat is None or lon is None:
                continue
            out.append(
                {
                    "id": p["stationIdentifier"],
                    "name": p.get("name") or p["stationIdentifier"],
                    "lat": lat,
                    "lon": lon,
                    "elevationM": elevation,
                }
            )
        return out

    async def observations(
        self, station_id: str, start: datetime, end: datetime
    ) -> list[dict[str, Any]]:
        """A station's reports between two instants, normalized (see `normalize_observations`)."""
        response = await self._get(
            OBSERVATIONS.format(station=station_id),
            params={
                "start": start.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
                "end": end.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
                "limit": 500,
            },
            headers={"Accept": "application/geo+json"},
        )
        return normalize_observations(response.json())

    async def point(self, lat: float, lon: float) -> dict[str, Any] | None:
        """The forecast grid covering a coordinate, or None where the NWS has no coverage."""
        try:
            response = await self._get(
                POINT.format(lat=lat, lon=lon), headers={"Accept": "application/geo+json"}
            )
        except ProviderError as e:
            if "HTTP 404" in e.message:
                return None
            raise
        props: dict[str, Any] = response.json()["properties"]
        return {"office": props["gridId"], "x": props["gridX"], "y": props["gridY"]}

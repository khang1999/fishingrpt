"""National Weather Service gridpoint forecasts, converted to SI hourly and daily weather."""

import math
import re
from collections.abc import Iterable
from datetime import UTC, date, datetime, timedelta
from typing import Any, Literal
from zoneinfo import ZoneInfo

from fishingrpt.models import DailyWeather, DayCoverage, HourlyWeather
from fishingrpt.models.weather import WeatherCondition
from fishingrpt.providers.base import Provider, ProviderError

POINT = "https://api.weather.gov/points/{lat:.4f},{lon:.4f}"
GRIDPOINT = "https://api.weather.gov/gridpoints/{office}/{x},{y}"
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


def summarize_day(
    day: list[HourlyWeather], d: date, kind: Literal["full", "remaining"]
) -> DailyWeather:
    gusts = [h.wind_gust_ms for h in day if h.wind_gust_ms is not None]
    return DailyWeather(
        date=d.isoformat(),
        coverage=DayCoverage(
            kind=kind,
            hours=len(day),
            starts_at=min(h.time for h in day),
            ends_at=max(h.time for h in day) + HOUR,
        ),
        condition=max((h.condition for h in day), key=lambda c: SEVERITY[c]),
        high_c=max(h.temperature_c for h in day),
        low_c=min(h.temperature_c for h in day),
        precip_probability_max=max(h.precip_probability for h in day),
        wind_speed_max_ms=max(h.wind_speed_ms for h in day),
        wind_gust_max_ms=max(gusts) if gusts else None,
        prevailing_wind_from_deg=mean_direction(
            [h.wind_from_deg for h in day], [h.wind_speed_ms for h in day]
        ),
    )


def full_day_from_hourly(
    hours: list[HourlyWeather], timezone: str, d: date, min_hours: int = 18
) -> DailyWeather | None:
    """A full day needs most of its hours forecast, or its highs and lows would mislead."""
    tz = ZoneInfo(timezone)
    day = [h for h in hours if h.time.astimezone(tz).date() == d]
    return summarize_day(day, d, "full") if len(day) >= min_hours else None


def remaining_day_from_hourly(
    hours: list[HourlyWeather], timezone: str, d: date, now: datetime, min_hours: int = 3
) -> DailyWeather | None:
    """The hours of `d` that are still ahead, for the day in progress.

    This is a different summary from a full day: it covers only the hours from the current
    one to the end of the local day, and says so in its coverage. Too few hours left, and
    there is nothing useful to summarize.
    """
    tz = ZoneInfo(timezone)
    day = [h for h in hours if h.time.astimezone(tz).date() == d and h.time + HOUR > now]
    return summarize_day(day, d, "remaining") if len(day) >= min_hours else None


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

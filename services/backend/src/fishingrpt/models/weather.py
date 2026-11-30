"""Hourly and daily weather in SI units; fractions are 0–1."""

from typing import Literal

from fishingrpt.models.base import CamelModel, Instant, LocalDate

WeatherCondition = Literal[
    "clear",
    "mostly-clear",
    "partly-cloudy",
    "mostly-cloudy",
    "overcast",
    "fog",
    "drizzle",
    "rain",
    "heavy-rain",
    "thunderstorm",
]


class HourlyWeather(CamelModel):
    time: Instant
    condition: WeatherCondition
    temperature_c: float
    feels_like_c: float | None
    precip_probability: float
    cloud_cover: float | None
    humidity: float | None
    pressure_hpa: float | None
    wind_speed_ms: float
    wind_gust_ms: float | None
    wind_from_deg: float


class DayCoverage(CamelModel):
    """The hours a daily summary was computed from, so a partial day is not read as a full one."""

    kind: Literal["full", "remaining"]
    hours: int
    starts_at: Instant
    ends_at: Instant


class DailyWeather(CamelModel):
    date: LocalDate
    coverage: DayCoverage
    condition: WeatherCondition
    high_c: float
    low_c: float
    precip_probability_max: float
    wind_speed_max_ms: float
    wind_gust_max_ms: float | None
    prevailing_wind_from_deg: float


class WeatherData(CamelModel):
    hourly: list[HourlyWeather]
    daily: list[DailyWeather]

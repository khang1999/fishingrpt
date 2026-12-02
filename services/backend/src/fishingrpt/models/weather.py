"""Hourly and daily weather in SI units; fractions are 0–1."""

from typing import Annotated, Literal

from pydantic import Field

from fishingrpt.models.base import CamelModel, Instant, LocalDate
from fishingrpt.models.common import DataSource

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


HourBasis = Literal["observed", "forecast"]


class HourObservation(CamelModel):
    """The station report an observed hour was taken from."""

    station_id: str
    reported_at: Instant


class HourlyWeather(CamelModel):
    """One clock hour of weather.

    `basis` says where the hour's values come from: a station report ("observed") or the forecast
    grid ("forecast"). A null value is a measurement that source did not supply, never zero, and
    nothing is borrowed from the other source to fill it. An observed hour carries the report it
    was taken from.
    """

    time: Instant
    basis: HourBasis = "forecast"
    observation: Annotated[HourObservation | None, Field(exclude_if=lambda v: v is None)] = None
    condition: WeatherCondition | None
    temperature_c: float | None
    feels_like_c: float | None
    precip_probability: float | None
    cloud_cover: float | None
    humidity: float | None
    pressure_hpa: float | None
    wind_speed_ms: float | None
    wind_gust_ms: float | None
    wind_from_deg: float | None


class DayCoverage(CamelModel):
    """The hours a daily summary was computed from, so a partial day is not read as a full one."""

    kind: Literal["full", "remaining"]
    hours: int
    starts_at: Instant
    ends_at: Instant
    # How many of `hours` came from station reports; the rest are forecast
    observed_hours: int = 0


class DaySlice(CamelModel):
    """Highs, lows and peak wind over only a day's observed hours, or only its forecast hours."""

    hours: int
    high_c: float | None
    low_c: float | None
    wind_speed_max_ms: float | None
    wind_gust_max_ms: float | None


class DailyWeather(CamelModel):
    """A day's summary. The top-level figures cover every hour counted in `coverage`, observed and
    forecast together; `observed` and `forecast` break out each source's own maximums."""

    date: LocalDate
    coverage: DayCoverage
    basis: Literal["observed", "forecast", "combined"] = "forecast"
    observed: Annotated[DaySlice | None, Field(exclude_if=lambda v: v is None)] = None
    forecast: Annotated[DaySlice | None, Field(exclude_if=lambda v: v is None)] = None
    condition: WeatherCondition | None
    high_c: float
    low_c: float
    # Forecast only: stations do not report a chance of rain
    precip_probability_max: float | None
    wind_speed_max_ms: float
    wind_gust_max_ms: float | None
    prevailing_wind_from_deg: float | None


class ObservationStatus(CamelModel):
    """How the station reports behind the elapsed hours fared, so a missing stretch can say why."""

    status: Literal["available", "stale", "unavailable"]
    # The reporting station; null when none was used
    source: DataSource | None
    fetched_at: Instant | None
    latest_report_at: Instant | None
    reason: str | None


class WeatherData(CamelModel):
    hourly: list[HourlyWeather]
    daily: list[DailyWeather]
    observations: ObservationStatus

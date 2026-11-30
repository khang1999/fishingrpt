"""Pydantic models for Fishing Report."""

from fishingrpt.models.astronomy import (
    AstronomyData,
    DailyAstronomy,
    MoonEvents,
    MoonPhase,
    MoonPhaseName,
    SolunarPeriod,
    SolunarPeriodType,
    SolunarTrigger,
    SunEvents,
)
from fishingrpt.models.forecast import DataSource, Forecast, ForecastMeta
from fishingrpt.models.location import Coordinates, Location, LocationSummary, NWSGridpoint
from fishingrpt.models.tides import TideData, TideEvent, TidePoint, TideType
from fishingrpt.models.weather import DailyForecast, HourlyWeather, WeatherData

__all__ = [
    "AstronomyData",
    "Coordinates",
    "DailyAstronomy",
    "DailyForecast",
    "DataSource",
    "Forecast",
    "ForecastMeta",
    "HourlyWeather",
    "Location",
    "LocationSummary",
    "MoonEvents",
    "MoonPhase",
    "MoonPhaseName",
    "NWSGridpoint",
    "SolunarPeriod",
    "SolunarPeriodType",
    "SolunarTrigger",
    "SunEvents",
    "TideData",
    "TideEvent",
    "TidePoint",
    "TideType",
    "WeatherData",
]

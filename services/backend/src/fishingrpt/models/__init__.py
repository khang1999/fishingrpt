"""Pydantic models for Fishing Report."""

from fishingrpt.models.location import Coordinates, Location, LocationSummary
from fishingrpt.models.tides import TideEvent, TideData, TideType
from fishingrpt.models.weather import HourlyWeather, DailyForecast, WeatherData
from fishingrpt.models.astronomy import SolunarPeriod, MoonPhase, AstronomyData
from fishingrpt.models.forecast import Forecast, ForecastMeta

__all__ = [
    "Coordinates",
    "Location",
    "LocationSummary",
    "TideEvent",
    "TideData",
    "TideType",
    "HourlyWeather",
    "DailyForecast",
    "WeatherData",
    "SolunarPeriod",
    "MoonPhase",
    "AstronomyData",
    "Forecast",
    "ForecastMeta",
]

"""Pydantic models mirroring the frontend contract in apps/web/lib/types."""

from fishingrpt.models.astronomy import AstronomyData, DailyAstronomy, SolunarPeriod
from fishingrpt.models.common import DatasetAvailable, DatasetMeta, DatasetUnavailable, DataSource
from fishingrpt.models.location import Coordinates, NWSGridpoint, Spot, SpotStations, Station
from fishingrpt.models.place import (
    Confidence,
    DatasetType,
    Place,
    PlaceStations,
    Provider,
    StationInfo,
    StationMatch,
)
from fishingrpt.models.tides import TideCurve, TideData, TideEvent
from fishingrpt.models.water import (
    CurrentEvent,
    Measured,
    TemperatureReading,
    TidalCurrents,
    WaterData,
    WaterTemperature,
    Waves,
)
from fishingrpt.models.weather import DailyWeather, DayCoverage, HourlyWeather, WeatherData

__all__ = [
    "AstronomyData",
    "Confidence",
    "Coordinates",
    "CurrentEvent",
    "DailyAstronomy",
    "DailyWeather",
    "DatasetType",
    "DayCoverage",
    "DataSource",
    "DatasetAvailable",
    "DatasetMeta",
    "DatasetUnavailable",
    "HourlyWeather",
    "Measured",
    "NWSGridpoint",
    "Place",
    "PlaceStations",
    "Provider",
    "SolunarPeriod",
    "Spot",
    "SpotStations",
    "Station",
    "StationInfo",
    "StationMatch",
    "TemperatureReading",
    "TidalCurrents",
    "TideCurve",
    "TideData",
    "TideEvent",
    "WaterData",
    "WaterTemperature",
    "Waves",
    "WeatherData",
]

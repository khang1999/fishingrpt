"""Pydantic models mirroring the frontend contract in apps/web/lib/types."""

from fishingrpt.models.astronomy import AstronomyData, DailyAstronomy, SolunarPeriod
from fishingrpt.models.common import DatasetAvailable, DatasetMeta, DatasetUnavailable, DataSource
from fishingrpt.models.location import (
    Confidence,
    Coordinates,
    NWSGridpoint,
    Spot,
    SpotStations,
    Station,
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
from fishingrpt.models.weather import (
    DailyWeather,
    DayCoverage,
    DaySlice,
    HourlyWeather,
    HourObservation,
    ObservationStatus,
    WeatherData,
)

__all__ = [
    "AstronomyData",
    "Confidence",
    "Coordinates",
    "CurrentEvent",
    "DailyAstronomy",
    "DailyWeather",
    "DayCoverage",
    "DaySlice",
    "DataSource",
    "DatasetAvailable",
    "DatasetMeta",
    "DatasetUnavailable",
    "HourObservation",
    "HourlyWeather",
    "Measured",
    "NWSGridpoint",
    "ObservationStatus",
    "SolunarPeriod",
    "Spot",
    "SpotStations",
    "Station",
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

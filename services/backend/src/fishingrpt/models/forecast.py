"""Combined forecast models."""

from datetime import datetime

from pydantic import BaseModel, Field

from fishingrpt.models.location import Location
from fishingrpt.models.tides import TideData
from fishingrpt.models.weather import WeatherData
from fishingrpt.models.astronomy import AstronomyData


class DataSource(BaseModel):
    """Metadata about a data source."""

    provider: str = Field(..., description="Data provider name")
    fetched_at: datetime = Field(..., description="When data was fetched")
    cached: bool = Field(False, description="Whether data was served from cache")
    stale: bool = Field(False, description="Whether cache data is expired")


class ForecastMeta(BaseModel):
    """Forecast metadata."""

    generated_at: datetime = Field(..., description="When forecast was assembled")
    timezone: str = Field(..., description="Location timezone")
    sources: dict[str, DataSource] = Field(default_factory=dict)
    warnings: list[str] = Field(default_factory=list)


class Forecast(BaseModel):
    """Complete fishing forecast for a location."""

    location: Location
    meta: ForecastMeta
    tides: TideData | None = None
    weather: WeatherData | None = None
    astronomy: AstronomyData | None = None

"""Weather models."""

from datetime import datetime

from pydantic import BaseModel, Field


class HourlyWeather(BaseModel):
    """Hourly weather forecast."""

    time: datetime = Field(..., description="Forecast time (UTC)")
    temperature: int = Field(..., description="Temperature in °F")
    wind_speed: int = Field(..., description="Wind speed in mph")
    wind_gust: int | None = Field(None, description="Wind gust in mph")
    wind_direction: str = Field(..., description="Cardinal direction (N, NE, etc.)")
    wind_degrees: int = Field(..., ge=0, lt=360, description="Wind direction in degrees")
    condition: str = Field(..., description="Short forecast description")
    icon: str = Field(..., description="Weather icon identifier")
    precip_probability: int | None = Field(None, ge=0, le=100, description="Precipitation %")


class DailyForecast(BaseModel):
    """Daily weather forecast."""

    date: str = Field(..., description="Date (YYYY-MM-DD)")
    name: str = Field(..., description="Day name (Today, Tonight, Monday, etc.)")
    high_temp: int | None = Field(None, description="High temperature in °F")
    low_temp: int | None = Field(None, description="Low temperature in °F")
    condition: str = Field(..., description="Forecast summary")
    precip_probability: int | None = Field(None, ge=0, le=100, description="Precipitation %")
    wind_speed: str = Field(..., description="Wind speed range")
    wind_direction: str = Field(..., description="Predominant wind direction")


class WeatherData(BaseModel):
    """Complete weather dataset for a location."""

    grid_id: str = Field(..., description="NWS grid identifier")
    hourly: list[HourlyWeather] = Field(default_factory=list)
    daily: list[DailyForecast] = Field(default_factory=list)
    fetched_at: datetime = Field(..., description="When data was retrieved")
    valid_from: datetime = Field(..., description="Start of coverage")
    valid_to: datetime = Field(..., description="End of coverage")

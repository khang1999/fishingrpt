"""Astronomy and solunar models."""

from datetime import datetime
from enum import Enum

from pydantic import BaseModel, Field


class MoonPhaseName(str, Enum):
    """Moon phase names."""

    NEW_MOON = "new_moon"
    WAXING_CRESCENT = "waxing_crescent"
    FIRST_QUARTER = "first_quarter"
    WAXING_GIBBOUS = "waxing_gibbous"
    FULL_MOON = "full_moon"
    WANING_GIBBOUS = "waning_gibbous"
    LAST_QUARTER = "last_quarter"
    WANING_CRESCENT = "waning_crescent"


class SolunarPeriodType(str, Enum):
    """Solunar period types."""

    MAJOR = "major"
    MINOR = "minor"


class SolunarTrigger(str, Enum):
    """What triggers the solunar period."""

    MOON_TRANSIT = "moon_transit"
    MOON_UNDERFOOT = "moon_underfoot"
    MOONRISE = "moonrise"
    MOONSET = "moonset"


class MoonPhase(BaseModel):
    """Moon phase information."""

    name: MoonPhaseName = Field(..., description="Phase name")
    illumination: float = Field(..., ge=0, le=1, description="Illumination fraction")
    age: float = Field(..., ge=0, description="Days since new moon")


class SunEvents(BaseModel):
    """Daily sun events."""

    rise: datetime | None = Field(None, description="Sunrise (UTC)")
    set: datetime | None = Field(None, description="Sunset (UTC)")
    transit: datetime | None = Field(None, description="Solar noon (UTC)")


class MoonEvents(BaseModel):
    """Daily moon events."""

    rise: datetime | None = Field(None, description="Moonrise (UTC)")
    set: datetime | None = Field(None, description="Moonset (UTC)")
    transit: datetime | None = Field(None, description="Moon transit (UTC)")


class SolunarPeriod(BaseModel):
    """Fishing activity period based on lunar position."""

    start: datetime = Field(..., description="Period start (UTC)")
    end: datetime = Field(..., description="Period end (UTC)")
    type: SolunarPeriodType = Field(..., description="Major or minor period")
    trigger: SolunarTrigger = Field(..., description="Astronomical trigger")
    rating: int = Field(..., ge=1, le=5, description="Intensity rating based on moon phase")


class DailyAstronomy(BaseModel):
    """Astronomy data for a single day."""

    date: str = Field(..., description="Date (YYYY-MM-DD)")
    moon_phase: MoonPhase
    sun: SunEvents
    moon: MoonEvents
    solunar_periods: list[SolunarPeriod] = Field(default_factory=list)


class AstronomyData(BaseModel):
    """Complete astronomy dataset for a location."""

    coordinates: tuple[float, float] = Field(..., description="(lat, lon)")
    timezone: str = Field(..., description="IANA timezone")
    days: list[DailyAstronomy] = Field(default_factory=list)
    calculated_at: datetime = Field(..., description="When calculations were performed")

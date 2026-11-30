"""Tide models."""

from datetime import datetime
from enum import Enum

from pydantic import BaseModel, Field


class TideType(str, Enum):
    """Tide event type."""

    HIGH = "high"
    LOW = "low"


class TideEvent(BaseModel):
    """High or low tide event."""

    time: datetime = Field(..., description="Event time (UTC)")
    height: float = Field(..., description="Water level in feet")
    type: TideType = Field(..., description="High or low tide")


class TidePoint(BaseModel):
    """Continuous tide data point."""

    time: datetime = Field(..., description="Time (UTC)")
    height: float = Field(..., description="Water level in feet")


class TideData(BaseModel):
    """Complete tide dataset for a location."""

    station_id: str = Field(..., description="NOAA station ID")
    station_name: str = Field(..., description="Station name")
    datum: str = Field("MLLW", description="Tidal datum")
    events: list[TideEvent] = Field(default_factory=list, description="High/low events")
    continuous: list[TidePoint] = Field(default_factory=list, description="Hourly predictions")
    fetched_at: datetime = Field(..., description="When data was retrieved")
    valid_from: datetime = Field(..., description="Start of coverage")
    valid_to: datetime = Field(..., description="End of coverage")

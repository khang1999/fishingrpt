"""Location models."""

from pydantic import BaseModel, Field


class Coordinates(BaseModel):
    """Geographic coordinates."""

    lat: float = Field(..., ge=-90, le=90, description="Latitude")
    lon: float = Field(..., ge=-180, le=180, description="Longitude")


class NWSGridpoint(BaseModel):
    """NWS forecast grid reference."""

    office: str = Field(..., description="NWS office code (e.g., AKQ)")
    grid_x: int = Field(..., ge=0, description="Grid X coordinate")
    grid_y: int = Field(..., ge=0, description="Grid Y coordinate")


class LocationSummary(BaseModel):
    """Location summary for search results."""

    id: str = Field(..., description="Unique location identifier")
    name: str = Field(..., description="Location name")
    region: str = Field(..., description="Region (city, state)")


class Location(BaseModel):
    """Full location with provider mappings."""

    id: str = Field(..., description="Unique location identifier")
    name: str = Field(..., description="Location name")
    region: str = Field(..., description="Region (city, state)")
    coordinates: Coordinates
    timezone: str = Field(..., description="IANA timezone (e.g., America/New_York)")

    # Provider resource mappings
    noaa_station_id: str | None = Field(None, description="NOAA CO-OPS station ID")
    nws_gridpoint: NWSGridpoint | None = Field(None, description="NWS forecast grid")

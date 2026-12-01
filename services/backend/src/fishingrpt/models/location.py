"""Catalog spots and the provider stations resolved for each."""

from typing import Literal

from fishingrpt.models.base import CamelModel

SpotType = Literal["inlet", "beach", "pier", "bay", "harbor", "bridge", "waterway", "point"]

# How well a station is likely to represent a place: matching.py in fishingrpt.catalog
Confidence = Literal["high", "medium"]


class Coordinates(CamelModel):
    lat: float
    lon: float


class Spot(CamelModel):
    """A place from the generated catalog (data/catalog); curated or searchable-only."""

    id: str
    name: str
    type: SpotType
    city_name: str | None = None
    state_name: str | None = None
    coordinates: Coordinates
    timezone: str


class Station(CamelModel):
    id: str
    name: str
    distance_km: float
    provider: Literal["coops", "ndbc"] = "coops"
    confidence: Confidence = "high"
    # Current prediction stations are addressed by station and depth bin
    bin: int | None = None


class NWSGridpoint(CamelModel):
    office: str
    grid_x: int
    grid_y: int


class SpotStations(CamelModel):
    tides: Station | None = None
    water_temperature: Station | None = None
    currents: Station | None = None
    waves: Station | None = None
    nws: NWSGridpoint | None = None

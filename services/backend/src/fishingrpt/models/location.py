"""Catalog spots and the provider stations resolved for each."""

from typing import Literal

from fishingrpt.models.base import CamelModel

SpotType = Literal["inlet", "beach", "pier", "bay", "harbor", "bridge", "waterway"]


class Coordinates(CamelModel):
    lat: float
    lon: float


class Spot(CamelModel):
    """Exported from the frontend catalog (apps/web/lib/catalog), its source of truth."""

    id: str
    name: str
    type: SpotType
    city_name: str
    state_name: str
    coordinates: Coordinates
    timezone: str


class Station(CamelModel):
    id: str
    name: str
    distance_km: float
    provider: Literal["coops", "ndbc"] = "coops"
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

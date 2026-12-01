"""Place and station matching contracts.

These types separate three concepts:
- Place: where someone wants to fish (coordinates, name, type, timezone)
- Station: where a measurement or prediction originates
- StationMatch: the link between a place and a station for one dataset
"""

from typing import Literal

from fishingrpt.models.base import CamelModel
from fishingrpt.models.location import Coordinates, SpotType

# Confidence levels for station matching
Confidence = Literal["high", "medium", "low"]

# Provider identifiers
Provider = Literal["coops", "ndbc", "nws"]

# Dataset types that need station matching
DatasetType = Literal["tides", "currents", "water_temperature", "waves", "weather"]


class Place(CamelModel):
    """A fishing location, either curated (in catalog) or dynamic (from GNIS/stations)."""

    id: str
    name: str
    type: SpotType
    coordinates: Coordinates
    timezone: str
    # Optional fields for curated places
    city_name: str | None = None
    state_name: str | None = None
    state_code: str | None = None
    # Curated places have static pages in the sitemap; dynamic ones use /place/?id=
    curated: bool = False
    # Only curated places with good data coverage should be indexed
    indexable: bool = False


class StationInfo(CamelModel):
    """A data source station (tide station, buoy, NWS grid point)."""

    id: str
    name: str
    provider: Provider
    coordinates: Coordinates
    # For current prediction stations
    bin: int | None = None
    # For NWS grid points
    office: str | None = None
    grid_x: int | None = None
    grid_y: int | None = None


class StationMatch(CamelModel):
    """The link between a place and a station for one dataset type."""

    dataset: DatasetType
    station_id: str
    station_name: str
    provider: Provider | str  # Allow unknown providers from places.json
    distance_km: float
    confidence: Confidence
    reason: str  # Human-readable explanation, e.g. "Same body of water, 1.2 km"
    # For current prediction stations
    bin: int | None = None


class PlaceStations(CamelModel):
    """All station matches for a place as a list."""

    matches: list[StationMatch] = []

    def get(self, dataset: DatasetType) -> StationMatch | None:
        """Get the match for a dataset, or None if not matched."""
        for m in self.matches:
            if m.dataset == dataset:
                return m
        return None

    def confidence_for(self, dataset: DatasetType) -> Confidence | None:
        """Get the confidence level for a dataset, or None if not matched."""
        match = self.get(dataset)
        return match.confidence if match else None

    def has_material_warning(self) -> bool:
        """True if any dataset has low confidence that affects usefulness."""
        for dataset in ["tides", "currents", "water_temperature"]:
            match = self.get(dataset)  # type: ignore[arg-type]
            if match and match.confidence == "low":
                return True
        return False

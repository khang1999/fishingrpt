"""Location catalog and station mappings.

Data sources (prioritized):
1. places.json - Full place index with station matches, confidence (from scripts/build_places.py)
2. catalog.json - Curated spots exported from frontend (apps/web: bun scripts/export-catalog.ts)
3. stations.json - Station mappings resolved from provider metadata (scripts/resolve_stations.py)
"""

import json
from functools import cache
from pathlib import Path
from typing import NamedTuple

from fishingrpt.models import Spot, SpotStations
from fishingrpt.models.place import Confidence, Place, PlaceStations, StationMatch

_DIR = Path(__file__).parent


class PlaceData(NamedTuple):
    """Full place record with stations and confidence."""

    place: Place
    stations: PlaceStations


@cache
def _places() -> dict[str, PlaceData]:
    """Load full place records from places.json if available."""
    places_path = _DIR / "places.json"
    if not places_path.exists():
        return {}

    data = json.loads(places_path.read_text())
    result = {}
    for p in data["places"]:
        # Build Place
        place = Place(
            id=p["id"],
            name=p["name"],
            type=p.get("type", "spot"),
            coordinates=p["coordinates"],
            timezone=p["timezone"],
            city_name=p.get("cityName"),
            state_name=p.get("stateName"),
            curated=p.get("curated", False),
            indexable=p.get("indexable", False),
        )

        # Build StationMatches from stations
        matches: list[StationMatch] = []
        stations = p.get("stations", {})
        for dataset_name in ["tides", "currents", "water_temperature", "waves", "weather"]:
            s = stations.get(dataset_name)
            if s and "id" in s:
                matches.append(
                    StationMatch(
                        dataset=dataset_name,  # type: ignore[arg-type]
                        station_id=s["id"],
                        station_name=s.get("name", ""),
                        provider=s.get("provider", "unknown"),  # type: ignore[arg-type]
                        distance_km=s.get("distanceKm", 0.0),
                        confidence=s.get("confidence", "medium"),  # type: ignore[arg-type]
                        reason=s.get("reason", ""),
                    )
                )

        result[p["id"]] = PlaceData(place, PlaceStations(matches=matches))

    return result


@cache
def spots() -> dict[str, Spot]:
    """Load spots from catalog.json (legacy format)."""
    data = json.loads((_DIR / "catalog.json").read_text())
    return {s["id"]: Spot.model_validate(s) for s in data["spots"]}


@cache
def _stations() -> dict[str, SpotStations]:
    """Load stations from stations.json (legacy format)."""
    data = json.loads((_DIR / "stations.json").read_text())
    return {spot_id: SpotStations.model_validate(s) for spot_id, s in data.items()}


def get_spot(spot_id: str) -> Spot | None:
    """Get a spot by ID."""
    return spots().get(spot_id)


def get_place(place_id: str) -> Place | None:
    """Get a place by ID with confidence data."""
    place_data = _places().get(place_id)
    if place_data:
        return place_data.place
    # Fall back to converting from legacy spot
    spot = get_spot(place_id)
    if not spot:
        return None
    return Place(
        id=spot.id,
        name=spot.name,
        type=spot.type,
        coordinates=spot.coordinates,
        timezone=spot.timezone,
        city_name=spot.city_name,
        state_name=spot.state_name,
        curated=True,
        indexable=True,
    )


def stations_for(spot_id: str) -> SpotStations:
    """Get station mappings for a spot (legacy API)."""
    return _stations().get(spot_id, SpotStations())


def place_stations(place_id: str) -> PlaceStations:
    """Get station matches with confidence for a place."""
    place_data = _places().get(place_id)
    if place_data:
        return place_data.stations
    return PlaceStations(matches=[])


def confidence_for(place_id: str, dataset: str) -> Confidence | None:
    """Get confidence level for a dataset at a place."""
    ps = place_stations(place_id)
    for match in ps.matches:
        if match.dataset == dataset:
            return match.confidence
    return None

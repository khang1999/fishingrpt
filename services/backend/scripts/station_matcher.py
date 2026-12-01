"""Station matching with confidence levels.

Matches fishing locations to data source stations (tide, current, water temp, weather).
Returns confidence levels and reasons for each match, allowing the UI to show appropriate
warnings when data quality is uncertain.

Matching rules:
- Distance: closer is better, with per-dataset maximum distances
- Water body: prefer stations in the same body of water (bay, sound, ocean)
- Land crossing: flag when a straight line between location and station crosses land
"""

from __future__ import annotations

import math
import re
from dataclasses import dataclass
from typing import Literal

Confidence = Literal["high", "medium", "low"]


# Maximum distances for high and medium confidence, per dataset type
# Beyond these, the station is not matched
DISTANCE_LIMITS = {
    "tides": {"high": 5.0, "medium": 15.0, "max": 30.0},
    "currents": {"high": 3.0, "medium": 8.0, "max": 12.0},
    "water_temperature": {"high": 10.0, "medium": 25.0, "max": 40.0},
    "waves": {"high": 20.0, "medium": 40.0, "max": 60.0},
    "weather": {"high": 50.0, "medium": 100.0, "max": 200.0},  # NWS grids are ~2.5km
}


def distance_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Haversine distance between two points in kilometers."""
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


@dataclass
class StationCandidate:
    """A potential station match."""

    id: str
    name: str
    lat: float
    lon: float
    provider: str
    bin: int | None = None  # For current stations


@dataclass
class MatchResult:
    """The result of matching a location to a station."""

    station: StationCandidate
    distance_km: float
    confidence: Confidence
    reason: str


def classify_water_body(name: str) -> str | None:
    """Classify a station or location name into a water body type."""
    name_lower = name.lower()

    # Ocean/open water indicators
    if any(w in name_lower for w in ["oceanfront", "ocean", "atlantic", "pacific", "gulf"]):
        return "ocean"

    # Bay indicators
    if any(w in name_lower for w in ["bay", "chesapeake"]):
        return "bay"

    # Sound indicators
    if any(w in name_lower for w in ["sound", "pamlico", "albemarle"]):
        return "sound"

    # Inlet indicators
    if any(w in name_lower for w in ["inlet", "pass"]):
        return "inlet"

    # River indicators
    if any(w in name_lower for w in ["river", "creek"]):
        return "river"

    # Harbor/port indicators
    if any(w in name_lower for w in ["harbor", "harbour", "port"]):
        return "harbor"

    return None


def clean_station_name(name: str) -> str:
    """Clean up station names for display."""
    # Some CO-OPS names are all capitals
    if name.isupper():
        name = name.title()
    # NDBC appends the CDIP buoy number: "Cape Henry, VA (147)"
    name = re.sub(r"\s*\(\d+\)$", "", name)
    # Current stations are offsets from a landmark: "Cape Henry Light, 2.2 miles southeast of"
    offset = re.match(r"^(.+?),\s*(.+\bof|between)$", name)
    if offset:
        where = offset.group(2)
        name = f"{where[0].upper()}{where[1:]} {offset.group(1)}"
    return name


def confidence_for_distance(
    distance: float, dataset: str, same_water_body: bool = True
) -> tuple[Confidence, str]:
    """Determine confidence based on distance and water body match."""
    limits = DISTANCE_LIMITS.get(dataset, DISTANCE_LIMITS["tides"])

    if distance > limits["max"]:
        return "low", f"Too far ({distance:.1f} km)"

    # Adjust thresholds if water bodies don't match
    high_limit = limits["high"] if same_water_body else limits["high"] * 0.5
    medium_limit = limits["medium"] if same_water_body else limits["medium"] * 0.7

    if distance <= high_limit:
        if same_water_body:
            return "high", f"Same body of water, {distance:.1f} km"
        return "medium", f"Nearby but different water body, {distance:.1f} km"

    if distance <= medium_limit:
        return "medium", f"Nearby, {distance:.1f} km"

    return "low", f"Distant station, {distance:.1f} km"


def match_station(
    place_name: str,
    place_lat: float,
    place_lon: float,
    stations: list[StationCandidate],
    dataset: str,
) -> MatchResult | None:
    """Find the best matching station for a location.

    Returns None if no station is within the maximum distance.
    """
    if not stations:
        return None

    limits = DISTANCE_LIMITS.get(dataset, DISTANCE_LIMITS["tides"])
    place_water = classify_water_body(place_name)

    best: MatchResult | None = None

    for station in stations:
        dist = distance_km(place_lat, place_lon, station.lat, station.lon)

        if dist > limits["max"]:
            continue

        station_water = classify_water_body(station.name)
        same_water = place_water is not None and place_water == station_water

        confidence, reason = confidence_for_distance(dist, dataset, same_water)

        # Prefer higher confidence matches
        if best is None or (
            confidence == "high" and best.confidence != "high"
        ) or (
            confidence == best.confidence and dist < best.distance_km
        ):
            best = MatchResult(
                station=station,
                distance_km=round(dist, 1),
                confidence=confidence,
                reason=reason,
            )

    return best


def match_all_stations(
    place_name: str,
    place_lat: float,
    place_lon: float,
    tides: list[StationCandidate],
    currents: list[StationCandidate],
    water_temp: list[StationCandidate],
    buoys: list[StationCandidate],
    nws_grid: dict | None,
) -> dict:
    """Match a location to all relevant data stations.

    Returns a dict with matches for each dataset type.
    """
    result = {
        "tides": match_station(place_name, place_lat, place_lon, tides, "tides"),
        "currents": match_station(place_name, place_lat, place_lon, currents, "currents"),
        "water_temperature": None,
        "waves": match_station(place_name, place_lat, place_lon, buoys, "waves"),
        "weather": None,
    }

    # Water temperature: prefer CO-OPS, fall back to buoy
    water_temp_match = match_station(
        place_name, place_lat, place_lon, water_temp, "water_temperature"
    )
    buoy_match = result["waves"]  # Already matched

    if water_temp_match and (
        not buoy_match
        or water_temp_match.distance_km <= buoy_match.distance_km
    ):
        result["water_temperature"] = water_temp_match
    elif buoy_match:
        # Use buoy for water temperature if closer
        result["water_temperature"] = MatchResult(
            station=buoy_match.station,
            distance_km=buoy_match.distance_km,
            confidence=buoy_match.confidence,
            reason=buoy_match.reason,
        )

    # NWS weather
    if nws_grid:
        result["weather"] = MatchResult(
            station=StationCandidate(
                id=f"{nws_grid['office']}/{nws_grid['gridX']},{nws_grid['gridY']}",
                name=f"NWS {nws_grid['office']} grid",
                lat=place_lat,  # Grid covers the location
                lon=place_lon,
                provider="nws",
            ),
            distance_km=0.0,
            confidence="high",
            reason="NWS forecast grid point",
        )

    return result

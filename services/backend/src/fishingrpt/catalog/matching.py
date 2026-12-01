"""Station matching: which station, if any, describes a place, one dataset at a time.

Each dataset is judged on its own. A tide station can be right for a place whose nearest
current station is not, and open-ocean buoys say nothing about a creek. For every candidate
within the dataset's maximum distance the matcher computes:

  1. a base confidence from distance (limits below),
  2. a one-level reduction when the straight line to the station runs mostly over land (at
     least BLOCKED_FRACTION of its length, so a line that only clips a generalised coastline
     does not count): a barrier island or peninsula, a signal of different water,
  3. a one-level reduction when both sit on known, different kinds of water (ocean versus
     sheltered), unless they are within a kilometre of each other.

It picks the best candidate by (confidence, then distance). Only high and medium matches are
used; a place whose best candidate is low gets no station for that dataset and the report says
so. Nothing is substituted from further away. `data/catalog/overrides.json` records reviewed
exceptions in either direction.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Literal

from fishingrpt.catalog.classify import water_body
from fishingrpt.catalog.geo import GridIndex
from fishingrpt.catalog.land import LandIndex

Confidence = Literal["high", "medium", "low"]
RANK: dict[Confidence, int] = {"high": 2, "medium": 1, "low": 0}
LEVELS: list[Confidence] = ["low", "medium", "high"]

Dataset = Literal["tides", "currents", "water_temperature", "waves"]


@dataclass(frozen=True)
class Limits:
    high: float
    medium: float
    maximum: float


# Kilometres. Currents are extremely local (one inlet channel differs from the next), tides
# carry across a bay entrance, buoys are offshore by nature.
LIMITS: dict[str, Limits] = {
    "tides": Limits(5, 15, 30),
    "currents": Limits(2, 6, 10),
    "water_temperature:coops": Limits(8, 25, 40),
    "water_temperature:ndbc": Limits(25, 45, 60),
    "waves:ndbc": Limits(25, 50, 60),
}
# Within this distance the water body signal is ignored: an inlet-entrance gauge is both
SAME_SPOT_KM = 1.0
BLOCKED_FRACTION = 0.3


@dataclass(frozen=True)
class Station:
    provider: str  # coops | ndbc
    id: str
    name: str
    lat: float
    lon: float
    bin: int | None = None

    @property
    def key(self) -> str:
        return f"{self.provider}:{self.id}" + (f":{self.bin}" if self.bin is not None else "")


@dataclass(frozen=True)
class PlaceFacts:
    id: str
    name: str
    type: str
    lat: float
    lon: float
    exposure: str | None  # "ocean" | "sheltered" | None


@dataclass(frozen=True)
class Candidate:
    station: Station
    distance_km: float
    land_km: float
    confidence: Confidence
    reason: str


@dataclass
class Decision:
    dataset: Dataset
    chosen: Candidate | None
    rejected: list[Candidate] = field(default_factory=list)
    unavailable_reason: str | None = None
    reviewed: bool = False


def _base(distance: float, limits: Limits) -> Confidence:
    if distance <= limits.high:
        return "high"
    if distance <= limits.medium:
        return "medium"
    return "low"


def _down(c: Confidence) -> Confidence:
    return LEVELS[max(RANK[c] - 1, 0)]


def judge(
    place: PlaceFacts,
    station: Station,
    distance: float,
    limits: Limits,
    land: LandIndex | None,
) -> Candidate:
    confidence = _base(distance, limits)
    notes = [f"{distance:.1f} km"]
    land_km = 0.0
    if land is not None and distance > SAME_SPOT_KM:
        land_km = land.crossing_km(place.lat, place.lon, station.lat, station.lon)
        if land_km / distance >= BLOCKED_FRACTION:
            confidence = _down(confidence)
            notes.append(f"{land_km:.1f} km of land between")
    place_body = water_body(place.name, place.type) if place.exposure is None else place.exposure
    station_body = water_body(station.name)
    if (
        place_body in ("ocean", "sheltered")
        and station_body in ("ocean", "sheltered")
        and place_body != station_body
        and distance > SAME_SPOT_KM
    ):
        confidence = _down(confidence)
        notes.append(f"station is on {station_body} water, place on {place_body} water")
    # A buoy is offshore by nature. It describes an ocean-facing place well, a sheltered or
    # unclassified one only roughly, so it never rates better than medium there.
    if station.provider == "ndbc" and place.exposure != "ocean" and confidence == "high":
        confidence = "medium"
        notes.append("buoy is outside the place's own water")
    return Candidate(station, round(distance, 1), round(land_km, 1), confidence, "; ".join(notes))


class StationSet:
    """One provider dataset's stations, indexed for radius queries."""

    def __init__(self, stations: list[Station]) -> None:
        self.stations = stations
        self._index = GridIndex(stations, lambda s: (s.lat, s.lon))

    def within(self, lat: float, lon: float, radius_km: float) -> list[tuple[float, Station]]:
        return self._index.within(lat, lon, radius_km)


def _best(candidates: list[Candidate]) -> Candidate | None:
    usable = [c for c in candidates if c.confidence != "low"]
    if not usable:
        return None
    return min(usable, key=lambda c: (-RANK[c.confidence], c.distance_km))


def match(
    place: PlaceFacts,
    dataset: Dataset,
    sources: dict[str, StationSet],
    land: LandIndex | None,
    review: dict[str, object] | None = None,
) -> Decision:
    """`sources` maps a limits key ('tides', 'water_temperature:ndbc', ...) to its stations."""
    if review:
        return _reviewed(place, dataset, sources, review)

    candidates: list[Candidate] = []
    for key, stations in sources.items():
        limits = LIMITS[key]
        for distance, station in stations.within(place.lat, place.lon, limits.maximum):
            candidates.append(judge(place, station, distance, limits, land))
    candidates.sort(key=lambda c: (-RANK[c.confidence], c.distance_km))
    chosen = _best(candidates)
    rejected = [c for c in candidates if c is not chosen][:3]
    if chosen:
        return Decision(dataset, chosen, rejected)
    if candidates:
        best = candidates[0]
        reason = f"nearest candidate rejected: {best.station.name} ({best.reason})"
    else:
        reason = "no station within range"
    return Decision(dataset, None, rejected, unavailable_reason=reason)


def _reviewed(
    place: PlaceFacts, dataset: Dataset, sources: dict[str, StationSet], review: dict[str, object]
) -> Decision:
    reason = str(review.get("reason", "reviewed"))
    if review.get("unavailable"):
        return Decision(dataset, None, unavailable_reason=f"reviewed: {reason}", reviewed=True)
    wanted = str(review["station"])
    for stations in sources.values():
        for station in stations.stations:
            if station.key == wanted or station.id == wanted:
                from fishingrpt.catalog.geo import distance_km

                d = distance_km(place.lat, place.lon, station.lat, station.lon)
                level: Confidence = review.get("confidence", "medium")  # type: ignore[assignment]
                return Decision(
                    dataset,
                    Candidate(station, round(d, 1), 0.0, level, f"reviewed: {reason}"),
                    reviewed=True,
                )
    raise ValueError(f"override for {place.id}/{dataset}: unknown station {wanted}")

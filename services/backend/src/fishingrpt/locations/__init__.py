"""Places and the stations matched to them.

One generated file, places.json, from `python -m fishingrpt.catalog build`. It holds every
searchable place and, per dataset, the station that represents it and how confidently.
Nothing here is edited by hand.
"""

import json
from functools import cache
from pathlib import Path
from typing import Any

from fishingrpt.models import Confidence, Coordinates, NWSGridpoint, Spot, SpotStations, Station

_FILE = Path(__file__).parent / "places.json"

STATE_NAMES = {
    "AL": "Alabama", "AK": "Alaska", "CA": "California", "CT": "Connecticut",
    "DE": "Delaware", "DC": "District of Columbia", "FL": "Florida", "GA": "Georgia",
    "HI": "Hawaii", "LA": "Louisiana", "ME": "Maine", "MD": "Maryland",
    "MA": "Massachusetts", "MS": "Mississippi", "NH": "New Hampshire", "NJ": "New Jersey",
    "NY": "New York", "NC": "North Carolina", "OR": "Oregon", "PA": "Pennsylvania",
    "RI": "Rhode Island", "SC": "South Carolina", "TX": "Texas", "VA": "Virginia",
    "WA": "Washington",
}  # fmt: skip


class Record:
    """One place as stored: the raw row plus the station table it indexes into."""

    __slots__ = ("row", "spot", "stations")

    def __init__(self, row: dict[str, Any], table: dict[str, list[Any]]) -> None:
        self.row = row
        state = row.get("state")
        self.spot = Spot(
            id=row["id"],
            name=row["name"],
            type=row["type"],
            city_name=row.get("city"),
            state_name=STATE_NAMES.get(state) if state else None,
            coordinates=Coordinates(lat=row["lat"], lon=row["lon"]),
            timezone=row["tz"],
        )
        found: dict[str, Station | None] = {}
        for dataset, (key, km, confidence) in row.get("matches", {}).items():
            name, _lat, _lon, *bin_ = table[key]
            provider, _, rest = key.partition(":")
            station_id = rest.split(":")[0]
            found[dataset] = Station(
                id=station_id,
                name=name,
                distance_km=km,
                provider=provider,
                confidence=confidence,
                bin=bin_[0] if bin_ else None,
            )
        grid = row.get("nws")
        self.stations = SpotStations(
            tides=found.get("tides"),
            currents=found.get("currents"),
            water_temperature=found.get("water_temperature"),
            waves=found.get("waves"),
            nws=NWSGridpoint(office=grid[0], grid_x=grid[1], grid_y=grid[2]) if grid else None,
        )


@cache
def _records() -> dict[str, Record]:
    data = json.loads(_FILE.read_text())
    table = data["stations"]
    return {row["id"]: Record(row, table) for row in data["places"]}


def get_spot(spot_id: str) -> Spot | None:
    record = _records().get(spot_id)
    return record.spot if record else None


def stations_for(spot_id: str) -> SpotStations:
    """The stations matched to a place; empty when the place is unknown or has none."""
    record = _records().get(spot_id)
    return record.stations if record else SpotStations()


def all_ids() -> list[str]:
    return list(_records())


def curated_ids() -> list[str]:
    return [i for i, r in _records().items() if r.row.get("tier") == "curated"]


def confidence_for(spot_id: str, dataset: str) -> Confidence | None:
    station = getattr(stations_for(spot_id), dataset, None)
    return station.confidence if station else None

"""Location catalog and station mappings.

catalog.json is exported from the frontend catalog (apps/web: bun scripts/export-catalog.ts).
stations.json is resolved from provider metadata (scripts/resolve_stations.py).
"""

import json
from functools import cache
from pathlib import Path

from fishingrpt.models import Spot, SpotStations

_DIR = Path(__file__).parent


@cache
def spots() -> dict[str, Spot]:
    data = json.loads((_DIR / "catalog.json").read_text())
    return {s["id"]: Spot.model_validate(s) for s in data["spots"]}


@cache
def _stations() -> dict[str, SpotStations]:
    data = json.loads((_DIR / "stations.json").read_text())
    return {spot_id: SpotStations.model_validate(s) for spot_id, s in data.items()}


def get_spot(spot_id: str) -> Spot | None:
    return spots().get(spot_id)


def stations_for(spot_id: str) -> SpotStations:
    return _stations().get(spot_id, SpotStations())

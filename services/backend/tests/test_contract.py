"""The models accept every frontend fixture and serialize it back unchanged."""

import json
from pathlib import Path

import pytest

from fishingrpt.models import AstronomyData, DataSource, TideData, WaterData, WeatherData

FIXTURES = Path(__file__).resolve().parents[3] / "apps" / "web" / "fixtures"
FILES = sorted(FIXTURES.glob("*.json"))


@pytest.mark.parametrize("path", FILES, ids=[p.stem for p in FILES])
def test_fixture_round_trip(path: Path) -> None:
    fixture = json.loads(path.read_text())
    pairs = [
        (TideData, fixture["tides"]["data"]),
        (AstronomyData, fixture["astronomy"]["data"]),
        (WeatherData, fixture["weather"]["data"]),
        (DataSource, fixture["tides"]["source"]),
    ]
    if "data" in fixture["water"]:
        pairs.append((WaterData, fixture["water"]["data"]))
    for model, payload in pairs:
        dumped = model.model_validate(payload).model_dump(mode="json", by_alias=True)
        assert dumped == payload, model.__name__


def test_fixtures_found() -> None:
    assert len(FILES) >= 13


def test_frontend_station_copy_matches() -> None:
    backend = (
        Path(__file__).resolve().parents[1] / "src" / "fishingrpt" / "locations" / "stations.json"
    )
    frontend = (
        Path(__file__).resolve().parents[3] / "apps" / "web" / "lib" / "catalog" / "stations.json"
    )
    assert frontend.read_text() == backend.read_text(), "run scripts/resolve_stations.py"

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


def test_web_catalog_agrees_with_the_backend_index() -> None:
    """Both read data/catalog; a curated spot the site lists must be one the API serves."""
    from fishingrpt.locations import curated_ids, get_spot

    web = json.loads(
        (
            Path(__file__).resolve().parents[3]
            / "apps"
            / "web"
            / "lib"
            / "catalog"
            / "generated"
            / "curated.json"
        ).read_text()
    )
    assert sorted(s["id"] for s in web["spots"]) == sorted(curated_ids())
    for s in web["spots"]:
        spot = get_spot(s["id"])
        assert spot is not None
        assert (spot.coordinates.lat, spot.coordinates.lon) == (s["lat"], s["lon"])

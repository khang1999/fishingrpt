"""Places that are searchable but not curated: forecast grids found on demand, and the failure
modes around them (unknown places, missing datasets, provider outages, concurrent visitors)."""

import asyncio
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from fishingrpt.api.main import app
from fishingrpt.api.routes.locations import get_service
from fishingrpt.cache import LocalCache
from fishingrpt.locations import get_spot, stations_for
from fishingrpt.providers import ProviderError
from fishingrpt.services.datasets import DatasetFailedError, DatasetService

NOW = datetime(2026, 11, 30, 15, 0, tzinfo=UTC)
# Searchable only: no entry in curated.json, so no NWS grid is stored for it
DYNAMIC = "gnis-1462353"  # Accotink Bay, VA: tides matched, grid not stored
NO_TIDES = "gnis-1135119"


class FakeNws:
    name = "National Weather Service"

    def __init__(self) -> None:
        self.point_calls = 0
        self.gridpoint_calls = 0
        self.down = False
        self.covered = True

    async def point(self, lat: float, lon: float) -> dict[str, Any] | None:
        self.point_calls += 1
        await asyncio.sleep(0)
        if self.down:
            raise ProviderError(self.name, "HTTP 503")
        return {"office": "LWX", "x": 90, "y": 70} if self.covered else None

    async def gridpoint(self, office: str, x: int, y: int) -> dict[str, Any]:
        self.gridpoint_calls += 1
        raise ProviderError(self.name, "HTTP 503")


class Clock:
    def __init__(self) -> None:
        self.now = NOW

    def __call__(self) -> datetime:
        return self.now


@pytest.fixture
def setup(tmp_path: Path) -> tuple[DatasetService, FakeNws, Clock]:
    nws, clock = FakeNws(), Clock()
    service = DatasetService(LocalCache(str(tmp_path)), nws=nws, clock=clock)  # type: ignore[arg-type]
    return service, nws, clock


async def test_grid_is_looked_up_once_and_reused(
    setup: tuple[DatasetService, FakeNws, Clock],
) -> None:
    service, nws, clock = setup
    spot = get_spot(DYNAMIC)
    assert spot and stations_for(DYNAMIC).nws is None
    first = await service.grid_for(spot)
    assert first and (first.office, first.grid_x, first.grid_y) == ("LWX", 90, 70)
    clock.now += timedelta(days=2)
    service.source_cache.clear_memo()
    assert await service.grid_for(spot) == first
    assert nws.point_calls == 1  # the second visitor, two days later, is served from the cache


async def test_concurrent_first_visitors_look_the_grid_up_once(
    setup: tuple[DatasetService, FakeNws, Clock],
) -> None:
    service, nws, _ = setup
    spot = get_spot(DYNAMIC)
    assert spot
    await asyncio.gather(*(service.grid_for(spot) for _ in range(8)))
    assert nws.point_calls == 1


async def test_no_nws_coverage_is_unavailable_not_an_error(
    setup: tuple[DatasetService, FakeNws, Clock],
) -> None:
    service, nws, _ = setup
    nws.covered = False
    spot = get_spot(DYNAMIC)
    assert spot
    result = await service.weather(spot)
    assert result.status == "unavailable"


async def test_grid_lookup_outage_fails_the_dataset_instead_of_guessing(
    setup: tuple[DatasetService, FakeNws, Clock],
) -> None:
    service, nws, _ = setup
    nws.down = True
    spot = get_spot(DYNAMIC)
    assert spot
    with pytest.raises(DatasetFailedError):
        await service.weather(spot)


async def test_curated_places_never_need_the_lookup(
    setup: tuple[DatasetService, FakeNws, Clock],
) -> None:
    service, nws, _ = setup
    spot = get_spot("rudee-inlet")
    assert spot
    assert await service.grid_for(spot) is not None
    assert nws.point_calls == 0


async def test_a_place_without_a_reliable_station_says_so(
    setup: tuple[DatasetService, FakeNws, Clock],
) -> None:
    service, _, _ = setup
    spot = get_spot(NO_TIDES)
    assert spot
    result = await service.tides(spot)
    assert result.status == "unavailable"
    assert "reliably" in result.reason  # type: ignore[union-attr]


@pytest.fixture
def client(setup: tuple[DatasetService, FakeNws, Clock]) -> Any:
    service, nws, _ = setup
    app.dependency_overrides[get_service] = lambda: service
    yield TestClient(app), nws
    app.dependency_overrides.clear()


def test_unknown_places_are_404_on_every_dataset(client: Any) -> None:
    http, _ = client
    for dataset in ("", "/tides", "/weather", "/water", "/astronomy"):
        assert http.get(f"/v1/locations/not-a-place{dataset}").status_code == 404, dataset


def test_hostile_ids_are_404_not_errors(client: Any) -> None:
    http, _ = client
    for bad in ("..%2f..%2fetc%2fpasswd", "%00", "a" * 5000, "gnis-1; drop"):
        assert http.get(f"/v1/locations/{bad}/tides").status_code == 404


def test_a_searchable_place_is_served_with_its_state(client: Any) -> None:
    http, _ = client
    body = http.get(f"/v1/locations/{DYNAMIC}").json()
    assert body["name"] == "Accotink Bay"
    assert body["cityName"] is None or isinstance(body["cityName"], str)
    assert body["stateName"] == "Virginia"


def test_every_place_id_passes_the_edge_filter() -> None:
    """infra/terraform/modules/frontend/api-viewer-request.js answers any other id with 404."""
    import re

    from fishingrpt.locations import all_ids

    edge = re.compile(r"^[a-z0-9-]+$")
    ids = all_ids()
    assert len(ids) > 10_000
    assert [i for i in ids if not edge.match(i) or len(i) > 80] == []

"""Dataset states: available, cached, stale after a provider failure, failed, unavailable."""

import asyncio
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from fishingrpt.api.caching import cache_control
from fishingrpt.api.main import app
from fishingrpt.api.routes.locations import get_service
from fishingrpt.cache import CacheKey, LocalCache
from fishingrpt.locations import get_spot
from fishingrpt.models import (
    DatasetAvailable,
    DatasetMeta,
    DatasetUnavailable,
    TideCurve,
    TideData,
    TideEvent,
)
from fishingrpt.providers import ProviderError
from fishingrpt.services.datasets import DatasetFailedError, DatasetService

NOW = datetime(2026, 11, 30, 15, 0, tzinfo=UTC)


class FakeCoops:
    name = "NOAA CO-OPS"

    def __init__(self) -> None:
        self.calls = 0
        self.fail = False

    async def tides(self, station_id: str, start: datetime, end: datetime) -> TideData:
        self.calls += 1
        if self.fail:
            raise ProviderError(self.name, "HTTP 503")
        return TideData(
            curve=TideCurve(start=start, interval_minutes=10, heights_m=[0.1, 0.2]),
            events=[TideEvent(time=start + timedelta(hours=3), type="high", height_m=0.9)],
        )


class Clock:
    def __init__(self) -> None:
        self.now = NOW

    def __call__(self) -> datetime:
        return self.now


@pytest.fixture
def setup(tmp_path: Path) -> tuple[DatasetService, FakeCoops, Clock]:
    coops, clock = FakeCoops(), Clock()
    service = DatasetService(LocalCache(str(tmp_path)), coops=coops, clock=clock)  # type: ignore[arg-type]
    return service, coops, clock


async def test_fetches_then_serves_from_cache(
    setup: tuple[DatasetService, FakeCoops, Clock],
) -> None:
    service, coops, clock = setup
    spot = get_spot("rudee-inlet")
    assert spot
    first = await service.tides(spot)
    assert first.status == "available"
    assert first.meta.sources[0].station_id == "8639208"
    assert first.meta.sources[0].is_nearby_station is False
    clock.now += timedelta(hours=1)
    second = await service.tides(spot)
    assert second.status == "available" and coops.calls == 1


async def test_stale_copy_when_the_provider_fails(
    setup: tuple[DatasetService, FakeCoops, Clock],
) -> None:
    service, coops, clock = setup
    # Use a very short TTL so we can test stale fallback within the same day
    original_ttl = service.settings.ttl_tides
    service.settings.ttl_tides = 60  # 1 minute
    try:
        spot = get_spot("rudee-inlet")
        assert spot
        await service.tides(spot)
        # Advance past the short TTL but within the same local day
        clock.now += timedelta(hours=2)
        service.source_cache.clear_memo()
        coops.fail = True
        result = await service.tides(spot)
        assert result.status == "stale"
        assert result.meta.fetched_at == NOW
        assert coops.calls == 2
    finally:
        service.settings.ttl_tides = original_ttl


async def test_failed_refresh_is_not_retried_until_the_backoff_passes(
    setup: tuple[DatasetService, FakeCoops, Clock],
) -> None:
    service, coops, clock = setup
    original_ttl = service.settings.ttl_tides
    service.settings.ttl_tides = 60  # Short TTL for testing
    try:
        spot = get_spot("rudee-inlet")
        assert spot
        await service.tides(spot)
        clock.now += timedelta(hours=2)  # Past TTL, within same day
        service.source_cache.clear_memo()
        coops.fail = True
        assert (await service.tides(spot)).status == "stale"
        assert coops.calls == 2
        # Within the backoff the provider is not asked again, even once it has recovered
        coops.fail = False
        clock.now += timedelta(seconds=30)
        service.source_cache.memo._values.clear()  # Clear memo but keep retry_after
        assert (await service.tides(spot)).status == "stale"
        assert coops.calls == 2
        clock.now += timedelta(seconds=31)
        service.source_cache.clear_memo()  # Clear both memo and retry_after
        assert (await service.tides(spot)).status == "available"
        assert coops.calls == 3
    finally:
        service.settings.ttl_tides = original_ttl


async def test_failure_without_cache_is_remembered_too(
    setup: tuple[DatasetService, FakeCoops, Clock],
) -> None:
    service, coops, clock = setup
    spot = get_spot("rudee-inlet")
    assert spot
    coops.fail = True
    for _ in range(3):
        with pytest.raises(DatasetFailedError):
            await service.tides(spot)
    assert coops.calls == 1
    coops.fail = False
    clock.now += timedelta(seconds=61)
    assert (await service.tides(spot)).status == "available"


async def test_a_provider_that_never_answers_is_cut_off(
    setup: tuple[DatasetService, FakeCoops, Clock],
) -> None:
    service, coops, clock = setup
    original_ttl = service.settings.ttl_tides
    service.settings.ttl_tides = 60  # Short TTL for testing
    try:
        spot = get_spot("rudee-inlet")
        assert spot
        await service.tides(spot)
        clock.now += timedelta(hours=2)  # Past TTL, within same day
        service.source_cache.clear_memo()

        async def hang(station_id: str, start: datetime, end: datetime) -> TideData:
            await asyncio.sleep(30)
            raise AssertionError("not reached")

        coops.tides = hang  # type: ignore[method-assign]
        service.source_cache.refresh_budget = 0.05
        started = asyncio.get_running_loop().time()
        result = await service.tides(spot)
        assert result.status == "stale"
        assert asyncio.get_running_loop().time() - started < 2
    finally:
        service.settings.ttl_tides = original_ttl


async def test_hung_provider_without_cache_fails_within_the_budget(
    setup: tuple[DatasetService, FakeCoops, Clock],
) -> None:
    service, coops, _ = setup
    spot = get_spot("rudee-inlet")
    assert spot

    async def hang(station_id: str, start: datetime, end: datetime) -> TideData:
        await asyncio.sleep(30)
        raise AssertionError("not reached")

    coops.tides = hang  # type: ignore[method-assign]
    service.source_cache.refresh_budget = 0.05
    with pytest.raises(DatasetFailedError, match="timed out"):
        await service.tides(spot)


async def test_failure_without_cache(setup: tuple[DatasetService, FakeCoops, Clock]) -> None:
    service, coops, _ = setup
    coops.fail = True
    spot = get_spot("rudee-inlet")
    assert spot
    with pytest.raises(DatasetFailedError):
        await service.tides(spot)


async def test_new_local_day_refetches(setup: tuple[DatasetService, FakeCoops, Clock]) -> None:
    service, coops, clock = setup
    spot = get_spot("rudee-inlet")
    assert spot
    await service.tides(spot)
    clock.now = datetime(2026, 12, 1, 5, 30, tzinfo=UTC)  # 00:30 in Virginia, within the TTL
    await service.tides(spot)
    assert coops.calls == 2


async def test_unavailable_without_a_station(
    setup: tuple[DatasetService, FakeCoops, Clock],
) -> None:
    service, _, _ = setup
    spot = get_spot("montauk-harbor")
    assert spot
    result = await service.water(spot.model_copy(update={"id": "nowhere"}))
    assert result.status == "unavailable"


@pytest.fixture
def client(setup: tuple[DatasetService, FakeCoops, Clock]) -> Any:
    service, coops, _ = setup
    app.dependency_overrides[get_service] = lambda: service
    yield TestClient(app), coops
    app.dependency_overrides.clear()


def test_route_serves_the_camel_case_contract(client: Any) -> None:
    http, _ = client
    body = http.get("/v1/locations/rudee-inlet/tides").json()
    assert body["status"] == "available"
    assert set(body["meta"]) == {"fetchedAt", "expiresAt", "sources", "isDemonstration"}
    assert body["meta"]["fetchedAt"] == "2026-11-30T15:00:00Z"
    assert set(body["data"]["curve"]) == {"start", "intervalMinutes", "heightsM"}
    assert body["data"]["events"][0]["heightM"] == 0.9


def test_route_errors(client: Any) -> None:
    http, coops = client
    assert http.get("/v1/locations/nowhere/tides").status_code == 404
    coops.fail = True
    response = http.get("/v1/locations/rudee-inlet/tides")
    assert response.status_code == 502
    assert "503" in response.json()["detail"]


def test_astronomy_route(client: Any) -> None:
    http, _ = client
    body = http.get("/v1/locations/mission-bay/astronomy").json()
    assert body["status"] == "available"
    assert len(body["data"]["days"]) == 9
    assert body["meta"]["sources"][0]["provider"] == "Astronomical calculation"


async def test_unreadable_cache_entry_is_a_miss(
    setup: tuple[DatasetService, FakeCoops, Clock],
) -> None:
    service, coops, _ = setup
    spot = get_spot("rudee-inlet")
    assert spot
    # Write a malformed entry to the source cache (keyed by station, not spot)
    await service.source_cache.cache.set(
        CacheKey("noaa", "tides/8639208"), {"data": {"old": "format"}}, 60
    )
    result = await service.tides(spot)
    assert result.status == "available" and coops.calls == 1


async def test_spots_on_the_same_station_share_one_provider_call(
    setup: tuple[DatasetService, FakeCoops, Clock],
) -> None:
    service, coops, _ = setup
    # The fishing pier and the oceanfront are both on the ocean side, so both use 8639168
    pier, oceanfront = (
        get_spot("virginia-beach-fishing-pier"),
        get_spot("virginia-beach-oceanfront"),
    )
    assert pier and oceanfront
    a, b = await service.tides(pier), await service.tides(oceanfront)
    assert a.status == b.status == "available"
    assert a.meta.sources[0].station_id == b.meta.sources[0].station_id == "8639168"
    assert coops.calls == 1


async def test_a_bay_spot_does_not_share_the_oceanfront_station(
    setup: tuple[DatasetService, FakeCoops, Clock],
) -> None:
    """Regression: a bay-side gauge 10 km away once replaced the ocean-side one."""
    service, coops, _ = setup
    bay, oceanfront = get_spot("lynnhaven-inlet"), get_spot("virginia-beach-oceanfront")
    assert bay and oceanfront
    a, b = await service.tides(bay), await service.tides(oceanfront)
    assert a.meta.sources[0].station_id == "8638888"
    assert b.meta.sources[0].station_id == "8639168"
    assert coops.calls == 2


async def test_concurrent_requests_build_once(
    setup: tuple[DatasetService, FakeCoops, Clock],
) -> None:
    service, coops, _ = setup
    spot = get_spot("rudee-inlet")
    assert spot
    results = await asyncio.gather(*(service.tides(spot) for _ in range(4)))
    assert all(r.status == "available" for r in results)
    assert coops.calls == 1


def test_responses_carry_cache_control(client: Any) -> None:
    http, _ = client
    fresh = http.get("/v1/locations/rudee-inlet/tides")
    assert (
        fresh.headers["cache-control"]
        == "public, max-age=900, stale-while-revalidate=60, stale-if-error=300"
    )


def test_cache_control_follows_the_dataset_state() -> None:
    meta = DatasetMeta(fetched_at=NOW, expires_at=NOW + timedelta(minutes=5), sources=[])
    data = TideData(curve=TideCurve(start=NOW, interval_minutes=10, heights_m=[]), events=[])
    available = DatasetAvailable[TideData](status="available", meta=meta, data=data)
    stale = DatasetAvailable[TideData](status="stale", meta=meta, data=data)
    assert (
        cache_control(available, NOW)
        == "public, max-age=300, stale-while-revalidate=60, stale-if-error=300"
    )
    assert cache_control(available, NOW + timedelta(hours=1)).startswith("public, max-age=0,")
    assert cache_control(stale, NOW) == "public, max-age=60"
    assert cache_control(DatasetUnavailable(reason="none"), NOW) == "public, max-age=3600"


def test_api_asks_crawlers_to_stay_away(client: Any) -> None:
    http, _ = client
    response = http.get("/robots.txt")
    assert response.status_code == 200
    assert "Disallow: /" in response.text

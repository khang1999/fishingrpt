"""Failure modes that matter in production: a provider that answers 200 with nothing,
outages with and without a cached copy, and the metrics that make each visible."""

import json
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import pytest

from fishingrpt.cache import LocalCache
from fishingrpt.config import get_settings
from fishingrpt.locations import get_spot
from fishingrpt.models import CurrentEvent, TideCurve, TideData, TideEvent
from fishingrpt.providers import ProviderError
from fishingrpt.providers.ndbc import BuoyObservation
from fishingrpt.services.datasets import DatasetFailedError, DatasetService

NOW = datetime(2026, 11, 30, 15, 0, tzinfo=UTC)


class Coops:
    name = "NOAA CO-OPS"

    def __init__(self) -> None:
        self.mode = "good"
        self.calls = 0

    async def tides(self, station_id: str, start: datetime, end: datetime) -> TideData:
        self.calls += 1
        if self.mode == "down":
            raise ProviderError(self.name, "HTTP 503")
        if self.mode == "empty":
            return TideData(
                curve=TideCurve(start=start, interval_minutes=10, heights_m=[]), events=[]
            )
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
def setup(tmp_path: Path) -> tuple[DatasetService, Coops, Clock]:
    coops, clock = Coops(), Clock()
    service = DatasetService(LocalCache(str(tmp_path)), coops=coops, clock=clock)  # type: ignore[arg-type]
    service.settings.ttl_tides = 60
    return service, coops, clock


def metrics(out: str) -> list[dict[str, Any]]:
    return [json.loads(line) for line in out.splitlines() if line.startswith('{"_aws"')]


async def test_an_empty_answer_does_not_replace_good_cached_data(
    setup: tuple[DatasetService, Coops, Clock],
) -> None:
    service, coops, clock = setup
    spot = get_spot("rudee-inlet")
    assert spot
    first = await service.tides(spot)
    assert first.status == "available"
    clock.now += timedelta(hours=2)
    service.source_cache.clear_memo()
    coops.mode = "empty"
    second = await service.tides(spot)
    assert second.status == "stale" and second.meta.fetched_at == NOW  # type: ignore[union-attr]


async def test_an_empty_answer_with_nothing_cached_fails_instead_of_showing_an_empty_report(
    setup: tuple[DatasetService, Coops, Clock],
) -> None:
    service, coops, _ = setup
    coops.mode = "empty"
    spot = get_spot("rudee-inlet")
    assert spot
    with pytest.raises(DatasetFailedError):
        await service.tides(spot)


async def test_recovery_after_an_outage_is_picked_up(
    setup: tuple[DatasetService, Coops, Clock],
) -> None:
    service, coops, clock = setup
    spot = get_spot("rudee-inlet")
    assert spot
    await service.tides(spot)
    clock.now += timedelta(hours=2)
    service.source_cache.clear_memo()
    coops.mode = "down"
    assert (await service.tides(spot)).status == "stale"
    coops.mode = "good"
    clock.now += timedelta(minutes=5)  # past the failure backoff
    service.source_cache.clear_memo()
    assert (await service.tides(spot)).status == "available"


def test_metrics_report_staleness_and_failure(
    setup: tuple[DatasetService, Coops, Clock], capsys: pytest.CaptureFixture[str]
) -> None:
    from fastapi.testclient import TestClient

    from fishingrpt.api.main import app
    from fishingrpt.api.routes.locations import get_service

    service, coops, clock = setup
    get_settings().emit_metrics = True
    app.dependency_overrides[get_service] = lambda: service
    try:
        http = TestClient(app)
        assert http.get("/v1/locations/rudee-inlet/tides").status_code == 200
        clock.now += timedelta(hours=2)
        service.source_cache.clear_memo()
        coops.mode = "down"
        assert http.get("/v1/locations/rudee-inlet/tides").status_code == 200  # stale
        service.source_cache.clear_memo()
        assert http.get("/v1/locations/not-a-place/tides").status_code == 404
        names = [
            next(k for k in m if k not in ("_aws", "Dataset", "Provider"))
            for m in metrics(capsys.readouterr().out)
        ]
    finally:
        get_settings().emit_metrics = False
        app.dependency_overrides.clear()
    assert "DataAgeSeconds" in names
    assert "StaleServed" in names
    assert "ProviderError" in names
    assert "LocationNotFound" in names


def test_metrics_are_silent_by_default(capsys: pytest.CaptureFixture[str]) -> None:
    from fishingrpt.metrics import emit

    emit("Anything", dataset="tides")
    assert capsys.readouterr().out == ""


def test_metric_lines_are_valid_emf(capsys: pytest.CaptureFixture[str]) -> None:
    from fishingrpt.metrics import emit

    get_settings().emit_metrics = True
    try:
        emit("DataAgeSeconds", 12.5, "Seconds", dataset="weather")
    finally:
        get_settings().emit_metrics = False
    [line] = metrics(capsys.readouterr().out)
    spec = line["_aws"]["CloudWatchMetrics"][0]
    assert spec["Namespace"] == "FishingReport"
    assert spec["Dimensions"] == [[], ["Dataset"]]
    assert spec["Metrics"] == [{"Name": "DataAgeSeconds", "Unit": "Seconds"}]
    assert line["DataAgeSeconds"] == 12.5 and line["Dataset"] == "weather"


class Buoy:
    name = "NOAA NDBC"

    def __init__(self) -> None:
        self.calls = 0

    async def observations(self, station_id: str) -> list[BuoyObservation]:
        self.calls += 1
        return [
            BuoyObservation(
                time=NOW - timedelta(minutes=10 * i),
                wave_height_m=0.8,
                dominant_period_s=7.0,
                wave_from_deg=90.0,
                water_temperature_c=11.5,
            )
            for i in range(30)
        ]


class Currents(Coops):
    async def currents(
        self, station_id: str, bin_: int | None, start: datetime, end: datetime
    ) -> list[CurrentEvent]:
        self.calls += 1
        return [
            CurrentEvent(
                time=start + timedelta(hours=2),
                type="max-flood",
                speed_ms=0.6,
                direction_to_deg=45.0,
            )
        ]


async def test_water_served_from_the_cache_matches_water_just_fetched(tmp_path: Path) -> None:
    """A cache hit once returned plain dicts and strings for buoy observations (a 500 in
    production). A second service with an empty in-process memo reads only from the cache."""
    spot = get_spot("lynnhaven-inlet")  # buoy temperature and waves, CO-OPS currents
    assert spot
    clock = Clock()

    def service(coops: Coops, buoy: Buoy) -> DatasetService:
        s = DatasetService(
            LocalCache(str(tmp_path)),
            coops=coops,  # type: ignore[arg-type]
            ndbc=buoy,  # type: ignore[arg-type]
            clock=clock,
        )
        s.settings.ttl_water = 600
        s.settings.ttl_tides = 600
        return s

    fetched = await service(Currents(), Buoy()).water(spot)
    coops, buoy = Currents(), Buoy()
    cached = await service(coops, buoy).water(spot)

    assert (coops.calls, buoy.calls) == (0, 0), "the second service must not reach a provider"
    assert fetched.status == cached.status == "available"
    assert cached.data == fetched.data  # type: ignore[union-attr]
    assert cached.data.temperature and cached.data.waves and cached.data.currents  # type: ignore[union-attr]


async def test_a_cache_entry_written_in_the_old_format_is_refetched(tmp_path: Path) -> None:
    """Buoy observations were once cached as strings. Those entries must not break the API."""
    from fishingrpt.cache import CacheKey

    cache = LocalCache(str(tmp_path))
    stale = {
        "data": ["BuoyObservation(time=datetime.datetime(2026, 11, 30), ...)"],
        "fetched_at": NOW.isoformat(),
        "expires_at": (NOW + timedelta(hours=1)).isoformat(),
    }
    await cache.set(CacheKey(namespace="ndbc", resource_id="observations/44087"), stale, 3600)
    spot = get_spot("lynnhaven-inlet")
    assert spot
    buoy = Buoy()
    service = DatasetService(cache, coops=Currents(), ndbc=buoy, clock=Clock())  # type: ignore[arg-type]
    result = await service.water(spot)
    assert result.status == "available" and buoy.calls == 1

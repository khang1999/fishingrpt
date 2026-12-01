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
from fishingrpt.models import TideCurve, TideData, TideEvent
from fishingrpt.providers import ProviderError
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

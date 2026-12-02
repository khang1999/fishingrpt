"""Runs the weather pipeline against the live National Weather Service for a set of places and
reports what the observed-hours feature did: which station, how many hours were measured, what was
missing, how many requests it cost and how long it took.

    .venv/bin/python scripts/validate_observations.py [--json out.json]

It uses the real service code with a throwaway local cache, a counting wrapper around the NWS
provider, and a clock it can set, so a morning, afternoon or evening view of today can be replayed
from the reports the feed still holds. Nothing is written to the deployed cache.
"""

import argparse
import asyncio
import json
import tempfile
import time
from collections import Counter
from datetime import UTC, datetime, timedelta
from typing import Any
from zoneinfo import ZoneInfo

from fishingrpt.cache import LocalCache
from fishingrpt.locations import get_spot
from fishingrpt.providers import ProviderError
from fishingrpt.providers.nws import NwsProvider
from fishingrpt.services.datasets import DatasetAvailable, DatasetService

PLACES = {
    "Rudee Inlet, VA": "rudee-inlet",
    "Lynnhaven Inlet, VA": "lynnhaven-inlet",
    "Montauk Harbor, NY": "montauk-harbor",
    "Key West, FL": "key-west-harbor",
    "San Diego, CA": "noaa-9410170",
    "Santa Cruz, CA": "noaa-9413745",
    "Half Moon Bay, CA": "noaa-9414131",
    "Newport, OR": "noaa-9435385",
    "Westport, WA": "noaa-9441102",
}


class CountingNws(NwsProvider):
    """The real provider, counting and timing requests, able to fail the observation ones."""

    def __init__(self) -> None:
        super().__init__()
        self.calls: Counter[str] = Counter()
        self.seconds: dict[str, float] = {}
        self.bytes_observations = 0
        self.fail_observations = False
        self.delay_observations = timedelta(0)

    async def _timed(self, name: str, coro: Any) -> Any:
        started = time.perf_counter()
        try:
            return await coro
        finally:
            self.calls[name] += 1
            self.seconds[name] = self.seconds.get(name, 0.0) + time.perf_counter() - started

    async def point(self, lat: float, lon: float) -> Any:
        return await self._timed("point", super().point(lat, lon))

    async def gridpoint(self, office: str, x: int, y: int) -> Any:
        return await self._timed("gridpoint", super().gridpoint(office, x, y))

    async def stations(self, office: str, grid_x: int, grid_y: int, limit: int = 20) -> Any:
        return await self._timed("stations", super().stations(office, grid_x, grid_y, limit))

    async def observations(self, station_id: str, start: datetime, end: datetime) -> Any:
        if self.fail_observations:
            self.calls["observations"] += 1
            raise ProviderError(self.name, "HTTP 503 (injected)")
        reports = await self._timed("observations", super().observations(station_id, start, end))
        self.bytes_observations += len(json.dumps(reports))
        if self.delay_observations:
            cutoff = end - self.delay_observations
            reports = [r for r in reports if datetime.fromisoformat(r["time"]) <= cutoff]
        return reports


class Clock:
    def __init__(self) -> None:
        self.now = datetime.now(UTC)

    def __call__(self) -> datetime:
        return self.now


def local_time(spot_tz: str, hour: int) -> datetime:
    tz = ZoneInfo(spot_tz)
    today = datetime.now(UTC).astimezone(tz).date()
    return datetime(today.year, today.month, today.day, hour, 20, tzinfo=tz).astimezone(UTC)


def describe(result: DatasetAvailable[Any], tz: str, now: datetime) -> dict[str, Any]:
    data = result.data
    today = now.astimezone(ZoneInfo(tz)).date()
    elapsed_end = now.replace(minute=0, second=0, microsecond=0)
    mine = [h for h in data.hourly if h.time.astimezone(ZoneInfo(tz)).date() == today]
    elapsed = [h for h in mine if h.time < elapsed_end]
    observed = [h for h in elapsed if h.basis == "observed"]
    forecast_in_past = [h for h in elapsed if h.basis == "forecast"]
    covered = {h.time for h in elapsed}
    local_midnight = datetime(today.year, today.month, today.day, tzinfo=ZoneInfo(tz))
    start = local_midnight.astimezone(UTC)
    hours_since_midnight = int((elapsed_end - start).total_seconds() // 3600)
    uncovered = [
        (start + timedelta(hours=i)).astimezone(ZoneInfo(tz)).strftime("%H:%M")
        for i in range(hours_since_midnight)
        if (start + timedelta(hours=i)) not in covered
    ]

    def share(values: list[Any]) -> str:
        return f"{sum(v is not None for v in values)}/{len(values)}" if values else "-"

    obs = data.observations
    day = next((d for d in data.daily if str(d.date) == str(today)), None)
    return {
        "status": obs.status,
        "reason": obs.reason,
        "station": obs.source.station_id if obs.source else None,
        "distance_km": obs.source.distance_km if obs.source else None,
        "confidence": obs.source.confidence if obs.source else None,
        "elapsed_hours": hours_since_midnight,
        "observed_hours": len(observed),
        "forecast_in_elapsed": len(forecast_in_past),
        "no_data_hours": uncovered,
        "gust_reported": share([h.wind_gust_ms for h in observed]),
        "condition_reported": share([h.condition for h in observed]),
        "direction_reported": share([h.wind_from_deg for h in observed]),
        "latest_report_age_min": (
            round((now - obs.latest_report_at).total_seconds() / 60)
            if obs.latest_report_at
            else None
        ),
        "today_basis": day.basis if day else None,
        "today_coverage": (
            f"{day.coverage.observed_hours} measured of {day.coverage.hours}" if day else None
        ),
        "today_peak_wind_ms": (
            {
                "observed": day.observed.wind_speed_max_ms if day.observed else None,
                "forecast": day.forecast.wind_speed_max_ms if day.forecast else None,
                "all": day.wind_speed_max_ms,
            }
            if day
            else None
        ),
        "later_days_forecast_only": all(
            d.basis == "forecast" and d.coverage.observed_hours == 0
            for d in data.daily
            if str(d.date) != str(today)
        ),
    }


async def run_place(name: str, spot_id: str) -> dict[str, Any]:
    spot = get_spot(spot_id)
    assert spot, spot_id
    out: dict[str, Any] = {"place": name, "spot": spot_id, "timezone": spot.timezone, "views": {}}
    nws, clock = CountingNws(), Clock()
    service = DatasetService(LocalCache(tempfile.mkdtemp()), nws=nws, clock=clock)  # type: ignore[arg-type]

    async def view(label: str, at: datetime) -> dict[str, Any]:
        clock.now = at
        before = Counter(nws.calls)
        started = time.perf_counter()
        result = await service.weather(spot)
        elapsed = time.perf_counter() - started
        assert isinstance(result, DatasetAvailable)
        info = describe(result, spot.timezone, at)
        info["seconds"] = round(elapsed, 2)
        info["calls"] = dict(nws.calls - before)
        return info

    # Time of day: the same place replayed at three moments of today. The first request is cold.
    for label, hour in (("morning 08:20", 8), ("afternoon 14:20", 14), ("evening 20:20", 20)):
        at = min(local_time(spot.timezone, hour), datetime.now(UTC))
        service.source_cache.clear_memo()
        out["views"][label] = await view(label, at)

    # The live moment, cold then warm from the disk cache, then warm from memory
    live = datetime.now(UTC)
    out["views"]["now (disk cache)"] = await view("now", live)
    out["views"]["now (memory)"] = await view("now", live)

    # Delayed reports: the station's last two hours have not arrived yet
    service.source_cache.clear_memo()
    nws.delay_observations = timedelta(hours=2)
    fresh = DatasetService(LocalCache(tempfile.mkdtemp()), nws=nws, clock=clock)  # type: ignore[arg-type]
    clock.now = live
    result = await fresh.weather(spot)
    assert isinstance(result, DatasetAvailable)
    out["views"]["delayed 2 h"] = describe(result, spot.timezone, live)
    nws.delay_observations = timedelta(0)

    # Provider outage on the observation feed only
    nws.fail_observations = True
    outage = DatasetService(LocalCache(tempfile.mkdtemp()), nws=nws, clock=clock)  # type: ignore[arg-type]
    result = await outage.weather(spot)
    assert isinstance(result, DatasetAvailable)
    info = describe(result, spot.timezone, live)
    info["forecast_hours_served"] = len(result.data.hourly)
    out["views"]["observations outage"] = info

    out["bytes_observations"] = nws.bytes_observations
    return out


async def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--json")
    parser.add_argument("--only")
    args = parser.parse_args()
    results = []
    for name, spot_id in PLACES.items():
        if args.only and args.only.lower() not in name.lower():
            continue
        try:
            results.append(await run_place(name, spot_id))
        except Exception as e:  # report and continue: one place failing is itself a finding
            results.append({"place": name, "spot": spot_id, "error": f"{type(e).__name__}: {e}"})
        print(json.dumps(results[-1], default=str), flush=True)
    if args.json:
        with open(args.json, "w") as f:
            json.dump(results, f, indent=2, default=str)


if __name__ == "__main__":
    asyncio.run(main())

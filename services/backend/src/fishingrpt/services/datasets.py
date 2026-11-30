"""Builds each forecast dataset for a spot, with caching and a stale fallback.

A dataset is current until its TTL passes or the local day changes. When it must be
refetched and the provider fails, the last cached copy is served as stale with its
age; with nothing cached the request fails and the report offers a retry.
"""

import asyncio
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from typing import Any, Literal, TypeVar
from zoneinfo import ZoneInfo

from pydantic import BaseModel, ValidationError

from fishingrpt.cache import Cache, CacheKey
from fishingrpt.config import get_settings
from fishingrpt.locations import stations_for
from fishingrpt.models import (
    AstronomyData,
    DatasetAvailable,
    DatasetMeta,
    DatasetUnavailable,
    DataSource,
    Measured,
    Spot,
    Station,
    TemperatureReading,
    TidalCurrents,
    TideData,
    WaterData,
    WaterTemperature,
    Waves,
    WeatherData,
)
from fishingrpt.models.common import MeasurementKind
from fishingrpt.providers import ProviderError
from fishingrpt.providers.astronomy import build_astronomy
from fishingrpt.providers.ndbc import BuoyObservation, NdbcProvider
from fishingrpt.providers.noaa import CoopsProvider
from fishingrpt.providers.nws import NwsProvider, daily_from_hourly, hourly_from_grid
from fishingrpt.services.memo import AsyncMemo

T = TypeVar("T", bound=BaseModel)
R = TypeVar("R")

# Farther than this, a station is labeled as nearby rather than at the spot
AT_SPOT_KM = 2.0
# Buoy observations older than this are not shown as current conditions
MAX_OBSERVATION_AGE = timedelta(hours=6)
RECENT_TEMPERATURES = timedelta(hours=24)
# How long a provider result is reused for other spots on the same station. Short, so
# a dataset built from a shared result is never much older than its fetch time says.
SHARED_RESULT_SECONDS = 600


class DatasetFailedError(Exception):
    """The provider failed and there is no cached copy to fall back on."""


@dataclass(frozen=True)
class Window:
    """Local days the report can show: yesterday for context, then the forecast week."""

    today: date
    start: datetime
    end: datetime


def window_for(spot: Spot, now: datetime) -> Window:
    tz = ZoneInfo(spot.timezone)
    today = now.astimezone(tz).date()

    def midnight(d: date) -> datetime:
        return datetime(d.year, d.month, d.day, tzinfo=tz).astimezone(UTC)

    return Window(today, midnight(today - timedelta(days=1)), midnight(today + timedelta(days=8)))


def station_source(provider: str, station: Station, kind: MeasurementKind) -> DataSource:
    return DataSource(
        provider=provider,
        station_id=station.id,
        station_name=station.name,
        kind=kind,
        is_nearby_station=station.distance_km > AT_SPOT_KM,
        distance_km=station.distance_km,
    )


def hourly_readings(observations: list[BuoyObservation], now: datetime) -> list[TemperatureReading]:
    """The latest buoy reading in each hour of the last day, oldest first."""
    by_hour: dict[datetime, TemperatureReading] = {}
    for o in sorted(observations, key=lambda o: o.time):
        if o.water_temperature_c is None or now - o.time > RECENT_TEMPERATURES:
            continue
        by_hour[o.time.replace(minute=0)] = TemperatureReading(
            time=o.time, value_c=o.water_temperature_c
        )
    return list(by_hour.values())


class DatasetService:
    def __init__(
        self,
        cache: Cache,
        coops: CoopsProvider | None = None,
        ndbc: NdbcProvider | None = None,
        nws: NwsProvider | None = None,
        clock: Callable[[], datetime] = lambda: datetime.now(UTC),
        memo: AsyncMemo | None = None,
    ) -> None:
        self.cache = cache
        self.coops = coops or CoopsProvider()
        self.ndbc = ndbc or NdbcProvider()
        self.nws = nws or NwsProvider()
        self.clock = clock
        self.memo = memo or AsyncMemo()
        self.settings = get_settings()
        self.refresh_budget = self.settings.refresh_budget
        self.failure_backoff = timedelta(seconds=self.settings.failure_backoff)
        # When each dataset may next ask its provider after a failed refresh
        self._retry_after: dict[tuple[str, str], datetime] = {}

    async def _shared(self, key: tuple[object, ...], fetch: Callable[[], Awaitable[R]]) -> R:
        return await self.memo.get(key, SHARED_RESULT_SECONDS, fetch)

    async def _load(
        self,
        name: str,
        spot: Spot,
        ttl: int,
        model: type[T],
        build: Callable[[Window], Awaitable[tuple[T, list[DataSource]]]],
    ) -> DatasetAvailable[T]:
        # Concurrent requests for the same dataset share one cache read and build
        return await self.memo.get(
            ("dataset", name, spot.id), 0, lambda: self._load_once(name, spot, ttl, model, build)
        )

    async def _load_once(
        self,
        name: str,
        spot: Spot,
        ttl: int,
        model: type[T],
        build: Callable[[Window], Awaitable[tuple[T, list[DataSource]]]],
    ) -> DatasetAvailable[T]:
        now = self.clock()
        window = window_for(spot, now)
        key = CacheKey(name, spot.id)
        entry = await self.cache.get(key)

        cached: tuple[str, DatasetMeta, T] | None = None
        if entry:
            # An entry from an older payload format counts as a miss
            try:
                cached = (
                    entry.data["today"],
                    DatasetMeta.model_validate(entry.data["meta"]),
                    model.model_validate(entry.data["data"]),
                )
            except (KeyError, TypeError, ValidationError):
                cached = None

        def from_cache(status: Literal["available", "stale"]) -> DatasetAvailable[T]:
            assert cached is not None
            _, meta, data = cached
            return DatasetAvailable[model](status=status, meta=meta, data=data)  # type: ignore[valid-type]

        if cached and cached[1].expires_at > now and cached[0] == window.today.isoformat():
            return from_cache("available")

        failing = (name, spot.id)
        retry_after = self._retry_after.get(failing)
        if retry_after is not None and now < retry_after:
            # A refresh just failed: do not ask the provider again yet
            if cached:
                return from_cache("stale")
            raise DatasetFailedError(f"{name} is unavailable; the data provider is not responding")
        try:
            async with asyncio.timeout(self.refresh_budget):
                data, sources = await build(window)
        except (ProviderError, TimeoutError) as e:
            self._retry_after[failing] = now + self.failure_backoff
            if cached:
                return from_cache("stale")
            message = str(e) if isinstance(e, ProviderError) else f"{name} took too long to load"
            raise DatasetFailedError(message) from e
        self._retry_after.pop(failing, None)

        meta = DatasetMeta(fetched_at=now, expires_at=now + timedelta(seconds=ttl), sources=sources)
        payload: dict[str, Any] = {
            "today": window.today.isoformat(),
            "meta": meta.model_dump(mode="json", by_alias=True),
            "data": data.model_dump(mode="json", by_alias=True),
        }
        # Kept past the TTL so a failed refresh can fall back to it
        await self.cache.set(key, payload, ttl * 30)
        return DatasetAvailable[model](status="available", meta=meta, data=data)  # type: ignore[valid-type]

    async def tides(self, spot: Spot) -> DatasetAvailable[TideData] | DatasetUnavailable:
        station = stations_for(spot.id).tides
        if station is None:
            return DatasetUnavailable(
                reason="No tide prediction station is close enough to this location."
            )

        async def build(w: Window) -> tuple[TideData, list[DataSource]]:
            data = await self._shared(
                ("coops-tides", station.id, w.start, w.end),
                lambda: self.coops.tides(station.id, w.start, w.end),
            )
            return data, [station_source("NOAA CO-OPS", station, "predicted")]

        return await self._load("tides", spot, self.settings.ttl_tides, TideData, build)

    async def astronomy(self, spot: Spot) -> DatasetAvailable[AstronomyData]:
        async def build(w: Window) -> tuple[AstronomyData, list[DataSource]]:
            c = spot.coordinates
            data = build_astronomy(c.lat, c.lon, spot.timezone, w.today - timedelta(days=1), 9)
            source = DataSource(
                provider="Astronomical calculation",
                station_id=None,
                station_name=None,
                kind="calculated",
                is_nearby_station=False,
                distance_km=None,
            )
            return data, [source]

        return await self._load(
            "astronomy", spot, self.settings.ttl_astronomy, AstronomyData, build
        )

    async def weather(self, spot: Spot) -> DatasetAvailable[WeatherData] | DatasetUnavailable:
        grid = stations_for(spot.id).nws
        if grid is None:
            return DatasetUnavailable(
                reason="The National Weather Service has no forecast for this location."
            )

        async def build(w: Window) -> tuple[WeatherData, list[DataSource]]:
            props = await self._shared(
                ("nws-gridpoint", grid.office, grid.grid_x, grid.grid_y),
                lambda: self.nws.gridpoint(grid.office, grid.grid_x, grid.grid_y),
            )
            hourly = hourly_from_grid(props, w.start, w.end)
            if not hourly:
                raise ProviderError(self.nws.name, "the forecast has no hourly values")
            dates = [w.today + timedelta(days=i) for i in range(7)]
            data = WeatherData(
                hourly=hourly, daily=daily_from_hourly(hourly, spot.timezone, dates, self.clock())
            )
            source = DataSource(
                provider="National Weather Service",
                station_id=f"{grid.office} {grid.grid_x},{grid.grid_y}",
                station_name="Forecast grid point",
                kind="forecast",
                is_nearby_station=False,
                distance_km=None,
            )
            return data, [source]

        return await self._load("weather", spot, self.settings.ttl_weather, WeatherData, build)

    async def water(self, spot: Spot) -> DatasetAvailable[WaterData] | DatasetUnavailable:
        stations = stations_for(spot.id)
        if not (stations.water_temperature or stations.currents or stations.waves):
            return DatasetUnavailable(
                reason="No water monitoring station is close enough to this location."
            )

        async def build(w: Window) -> tuple[WaterData, list[DataSource]]:
            now = self.clock()
            failures: list[ProviderError] = []

            # Temperature and waves often come from the same buoy, shared by nearby spots
            async def buoy(station_id: str) -> list[BuoyObservation]:
                return await self._shared(
                    ("ndbc-observations", station_id),
                    lambda: self.ndbc.observations(station_id),
                )

            async def attempt[R](part: Callable[[], Awaitable[R | None]]) -> R | None:
                # One failing station leaves the other water measurements in place
                try:
                    return await part()
                except ProviderError as e:
                    failures.append(e)
                    return None

            async def temperature() -> WaterTemperature | None:
                station = stations.water_temperature
                if station is None:
                    return None
                if station.provider == "ndbc":
                    readings = hourly_readings(await buoy(station.id), now)
                    provider = "NOAA NDBC"
                else:
                    recorded = await self._shared(
                        ("coops-water-temperature", station.id),
                        lambda: self.coops.water_temperature(station.id),
                    )
                    readings = [r for r in recorded if now - r.time <= RECENT_TEMPERATURES]
                    provider = "NOAA CO-OPS"
                if not readings or now - readings[-1].time > MAX_OBSERVATION_AGE:
                    return None
                latest = readings[-1]
                return WaterTemperature(
                    latest=Measured[float](
                        value=latest.value_c,
                        time=latest.time,
                        source=station_source(provider, station, "observed"),
                    ),
                    recent=readings,
                )

            async def currents() -> TidalCurrents | None:
                station = stations.currents
                if station is None:
                    return None
                events = await self._shared(
                    ("coops-currents", station.id, station.bin, w.start, w.end),
                    lambda: self.coops.currents(station.id, station.bin, w.start, w.end),
                )
                return TidalCurrents(
                    source=station_source("NOAA CO-OPS", station, "predicted"), events=events
                )

            async def waves() -> Measured[Waves] | None:
                station = stations.waves
                if station is None:
                    return None
                for o in await buoy(station.id):  # newest first
                    if now - o.time > MAX_OBSERVATION_AGE:
                        return None
                    if o.wave_height_m is not None and o.dominant_period_s is not None:
                        return Measured[Waves](
                            value=Waves(
                                height_m=o.wave_height_m,
                                period_s=o.dominant_period_s,
                                from_deg=o.wave_from_deg,
                            ),
                            time=o.time,
                            source=station_source("NOAA NDBC", station, "observed"),
                        )
                return None

            data = WaterData(
                temperature=await attempt(temperature),
                currents=await attempt(currents),
                waves=await attempt(waves),
                salinity_psu=None,
            )
            parts = [data.temperature, data.currents, data.waves]
            if failures and all(p is None for p in parts):
                raise failures[0]
            sources: list[DataSource] = []
            for s in (
                data.temperature.latest.source if data.temperature else None,
                data.currents.source if data.currents else None,
                data.waves.source if data.waves else None,
            ):
                if s is not None and s not in sources:
                    sources.append(s)
            return data, sources

        return await self._load("water", spot, self.settings.ttl_water, WaterData, build)

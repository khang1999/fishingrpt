"""Builds each forecast dataset for a place, with source-keyed caching.

Provider responses are cached by their data source (station, grid point) rather than
by the place requesting them. Two places using the same tide station share one cached
response. Place-specific assembly (timezone formatting, distance labels) happens per
request.

A dataset is current until its TTL passes or the local day changes. When it must be
refetched and the provider fails, the last cached copy is served as stale; with nothing
cached the request fails and the report offers a retry.
"""

from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from typing import Any, TypeVar
from zoneinfo import ZoneInfo

from pydantic import TypeAdapter

from fishingrpt.cache import (
    Cache,
    CurrentsCacheKey,
    NDBCObservationsCacheKey,
    NWSForecastCacheKey,
    NWSPointCacheKey,
    TidesCacheKey,
    WaterTempCacheKey,
)
from fishingrpt.config import get_settings
from fishingrpt.locations import stations_for
from fishingrpt.metrics import emit
from fishingrpt.models import (
    AstronomyData,
    CurrentEvent,
    DatasetAvailable,
    DatasetMeta,
    DatasetUnavailable,
    DataSource,
    Measured,
    NWSGridpoint,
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
from fishingrpt.services.source_cache import CachedResult, SourceCache

# Farther than this, a station is labeled as nearby rather than at the spot
AT_SPOT_KM = 2.0
# Buoy observations older than this are not shown as current conditions
MAX_OBSERVATION_AGE = timedelta(hours=6)
RECENT_TEMPERATURES = timedelta(hours=24)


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
        confidence=station.confidence,
    )


def _decode_observations(stored: list[dict[str, Any]]) -> list[BuoyObservation]:
    """Buoy observations as the cache stores them (JSON), back to what the provider returns."""
    return [
        BuoyObservation(
            time=datetime.fromisoformat(o["time"]),
            wave_height_m=o["wave_height_m"],
            dominant_period_s=o["dominant_period_s"],
            wave_from_deg=o["wave_from_deg"],
            water_temperature_c=o["water_temperature_c"],
        )
        for o in stored
    ]


_decode_temperatures = TypeAdapter(list[TemperatureReading]).validate_python
_decode_currents = TypeAdapter(list[CurrentEvent]).validate_python
_decode_tides = TypeAdapter(TideData).validate_python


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
    ) -> None:
        self.coops = coops or CoopsProvider()
        self.ndbc = ndbc or NdbcProvider()
        self.nws = nws or NwsProvider()
        self.clock = clock
        self.settings = get_settings()
        # Source-keyed cache for provider data
        self.source_cache = SourceCache(
            cache,
            clock=clock,
            refresh_budget=self.settings.refresh_budget,
            failure_backoff=self.settings.failure_backoff,
        )
        # In-process memo for astronomy (computed, not fetched)
        self.memo = AsyncMemo()

    def _meta(
        self, sources: list[DataSource], ttl: int, fetched_at: datetime | None = None
    ) -> DatasetMeta:
        """Build metadata for a dataset response."""
        now = self.clock()
        return DatasetMeta(
            fetched_at=fetched_at or now,
            expires_at=(fetched_at or now) + timedelta(seconds=ttl),
            sources=sources,
        )

    async def tides(self, spot: Spot) -> DatasetAvailable[TideData] | DatasetUnavailable:
        station = stations_for(spot.id).tides
        if station is None:
            return DatasetUnavailable(
                reason="No tide prediction station reliably represents this location."
            )

        window = window_for(spot, self.clock())
        source_key = TidesCacheKey(
            station_id=station.id,
            start=window.start,
            end=window.end,
        )

        try:
            result = await self.source_cache.get(
                source_key,
                self.settings.ttl_tides,
                lambda: self._valid_tides(station.id, window),
                decode=_decode_tides,
            )
        except ProviderError as e:
            raise DatasetFailedError(str(e)) from e

        sources = [station_source("NOAA CO-OPS", station, "predicted")]
        return DatasetAvailable(
            status="stale" if result.is_stale else "available",
            meta=self._meta(sources, self.settings.ttl_tides, result.fetched_at),
            data=result.data,
        )

    async def astronomy(self, spot: Spot) -> DatasetAvailable[AstronomyData]:
        """Astronomy is computed locally, not fetched from a provider."""
        window = window_for(spot, self.clock())

        # Round coordinates to reduce memo keys (astronomy doesn't need high precision)
        coord_key = (round(spot.coordinates.lat, 2), round(spot.coordinates.lon, 2))

        async def compute() -> AstronomyData:
            return build_astronomy(
                spot.coordinates.lat,
                spot.coordinates.lon,
                spot.timezone,
                window.today - timedelta(days=1),
                9,
            )

        data = await self.memo.get(
            ("astronomy", coord_key, window.today),
            self.settings.ttl_astronomy,
            compute,
        )

        source = DataSource(
            provider="Astronomical calculation",
            station_id=None,
            station_name=None,
            kind="calculated",
            is_nearby_station=False,
            distance_km=None,
        )
        return DatasetAvailable(
            status="available",
            meta=self._meta([source], self.settings.ttl_astronomy),
            data=data,
        )

    async def _valid_tides(self, station_id: str, window: Window) -> TideData:
        """A provider answering 200 with no predictions is an outage; it must not replace
        good cached data, so it fails the refresh and the cached copy is served as stale."""
        data = await self.coops.tides(station_id, window.start, window.end)
        if not data.events or not data.curve.heights_m:
            emit("DatasetInvalid", dataset="tides")
            raise ProviderError("NOAA CO-OPS", "returned no tide predictions")
        return data

    async def _valid_grid(self, grid: NWSGridpoint, window: Window) -> dict[str, Any]:
        props = await self.nws.gridpoint(grid.office, grid.grid_x, grid.grid_y)
        if not hourly_from_grid(props, window.start, window.end):
            emit("DatasetInvalid", dataset="weather")
            raise ProviderError("National Weather Service", "returned no hourly values")
        return props

    async def grid_for(self, spot: Spot) -> NWSGridpoint | None:
        """The forecast grid for a place: listed in the catalog, or looked up once and cached."""
        listed = stations_for(spot.id).nws
        if listed is not None:
            return listed
        lat, lon = spot.coordinates.lat, spot.coordinates.lon
        result = await self.source_cache.get(
            NWSPointCacheKey(lat, lon),
            self.settings.ttl_nws_point,
            lambda: self.nws.point(lat, lon),
            stale_ttl_seconds=self.settings.ttl_nws_point * 3,
        )
        found = result.data
        if not found:
            return None
        return NWSGridpoint(office=found["office"], grid_x=found["x"], grid_y=found["y"])

    async def weather(self, spot: Spot) -> DatasetAvailable[WeatherData] | DatasetUnavailable:
        try:
            grid = await self.grid_for(spot)
        except ProviderError as e:
            raise DatasetFailedError(str(e)) from e
        if grid is None:
            return DatasetUnavailable(
                reason="The National Weather Service has no forecast for this location."
            )

        window = window_for(spot, self.clock())
        source_key = NWSForecastCacheKey(
            office=grid.office,
            grid_x=grid.grid_x,
            grid_y=grid.grid_y,
        )

        try:
            result = await self.source_cache.get(
                source_key,
                self.settings.ttl_weather,
                lambda: self._valid_grid(grid, window),
            )
        except ProviderError as e:
            raise DatasetFailedError(str(e)) from e

        hourly = hourly_from_grid(result.data, window.start, window.end)
        if not hourly:
            raise DatasetFailedError("The forecast has no hourly values")

        dates = [window.today + timedelta(days=i) for i in range(7)]
        data = WeatherData(
            hourly=hourly,
            daily=daily_from_hourly(hourly, spot.timezone, dates, self.clock()),
        )

        source = DataSource(
            provider="National Weather Service",
            station_id=f"{grid.office} {grid.grid_x},{grid.grid_y}",
            station_name="Forecast grid point",
            kind="forecast",
            is_nearby_station=False,
            distance_km=None,
        )
        return DatasetAvailable(
            status="stale" if result.is_stale else "available",
            meta=self._meta([source], self.settings.ttl_weather, result.fetched_at),
            data=data,
        )

    async def water(self, spot: Spot) -> DatasetAvailable[WaterData] | DatasetUnavailable:
        stations = stations_for(spot.id)
        if not (stations.water_temperature or stations.currents or stations.waves):
            return DatasetUnavailable(
                reason="No water monitoring station reliably represents this location."
            )

        now = self.clock()
        window = window_for(spot, now)
        failures: list[ProviderError] = []
        any_stale = False
        earliest_fetch: datetime | None = None

        def track_result[T](result: CachedResult[T]) -> CachedResult[T]:
            nonlocal any_stale, earliest_fetch
            if result.is_stale:
                any_stale = True
            if earliest_fetch is None or result.fetched_at < earliest_fetch:
                earliest_fetch = result.fetched_at
            return result

        R = TypeVar("R")

        async def attempt(part: Callable[[], Awaitable[R | None]]) -> R | None:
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
                ndbc_key = NDBCObservationsCacheKey(station_id=station.id)
                ndbc_result = await self.source_cache.get(
                    ndbc_key,
                    self.settings.ttl_water,
                    lambda: self.ndbc.observations(station.id),
                    decode=_decode_observations,
                )
                track_result(ndbc_result)
                readings = hourly_readings(ndbc_result.data, now)
                provider = "NOAA NDBC"
            else:
                coops_key = WaterTempCacheKey(station_id=station.id)
                coops_result = await self.source_cache.get(
                    coops_key,
                    self.settings.ttl_water,
                    lambda: self.coops.water_temperature(station.id),
                    decode=_decode_temperatures,
                )
                track_result(coops_result)
                readings = [r for r in coops_result.data if now - r.time <= RECENT_TEMPERATURES]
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

            source_key = CurrentsCacheKey(
                station_id=station.id,
                bin=station.bin or 1,
                start=window.start,
                end=window.end,
            )
            result = await self.source_cache.get(
                source_key,
                self.settings.ttl_tides,  # Same TTL as tides
                lambda: self.coops.currents(station.id, station.bin, window.start, window.end),
                decode=_decode_currents,
            )
            track_result(result)
            return TidalCurrents(
                source=station_source("NOAA CO-OPS", station, "predicted"),
                events=result.data,
            )

        async def waves() -> Measured[Waves] | None:
            station = stations.waves
            if station is None:
                return None

            source_key = NDBCObservationsCacheKey(station_id=station.id)
            result = await self.source_cache.get(
                source_key,
                self.settings.ttl_water,
                lambda: self.ndbc.observations(station.id),
                decode=_decode_observations,
            )
            track_result(result)

            for o in result.data:  # newest first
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
            raise DatasetFailedError(str(failures[0]))

        sources: list[DataSource] = []
        for s in (
            data.temperature.latest.source if data.temperature else None,
            data.currents.source if data.currents else None,
            data.waves.source if data.waves else None,
        ):
            if s is not None and s not in sources:
                sources.append(s)

        return DatasetAvailable(
            status="stale" if any_stale else "available",
            meta=self._meta(sources, self.settings.ttl_water, earliest_fetch),
            data=data,
        )

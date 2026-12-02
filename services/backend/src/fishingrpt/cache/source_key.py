"""Source-keyed cache keys.

Cache keys include every parameter that changes the provider response.
Provider responses are normalized to UTC and consistent units before caching.

Structure:
  cache/v2/
    noaa/
      tides/{station}/{window}/{datum}/{interval}
      currents/{station}/{bin}/{window}
      water-temp/{station}
    nws/
      forecast/{office}/{gridX}/{gridY}
      point/{lat},{lon}
      stations/{office}/{gridX}/{gridY}
      observations/{station}
    ndbc/
      observations/{station}
"""

from dataclasses import dataclass
from datetime import datetime

# Cache version prefix for safe migrations
CACHE_VERSION = "v2"


@dataclass(frozen=True)
class TidesCacheKey:
    """NOAA CO-OPS tide predictions."""

    station_id: str
    start: datetime  # UTC
    end: datetime  # UTC
    datum: str = "MLLW"
    interval: str = "hilo"  # hilo (high/low only) or 6 (6-minute)

    def __str__(self) -> str:
        window = f"{self.start.date()}_{self.end.date()}"
        return f"{CACHE_VERSION}/noaa/tides/{self.station_id}/{window}/{self.datum}/{self.interval}"


@dataclass(frozen=True)
class CurrentsCacheKey:
    """NOAA CO-OPS tidal current predictions."""

    station_id: str
    bin: int
    start: datetime  # UTC
    end: datetime  # UTC

    def __str__(self) -> str:
        window = f"{self.start.date()}_{self.end.date()}"
        return f"{CACHE_VERSION}/noaa/currents/{self.station_id}/{self.bin}/{window}"


@dataclass(frozen=True)
class WaterTempCacheKey:
    """NOAA CO-OPS water temperature observations."""

    station_id: str
    # Recent observations, no date range needed (always latest)

    def __str__(self) -> str:
        return f"{CACHE_VERSION}/noaa/water-temp/{self.station_id}"


@dataclass(frozen=True)
class NWSForecastCacheKey:
    """National Weather Service gridpoint forecast."""

    office: str
    grid_x: int
    grid_y: int

    def __str__(self) -> str:
        return f"{CACHE_VERSION}/nws/forecast/{self.office}/{self.grid_x}/{self.grid_y}"


@dataclass(frozen=True)
class NWSPointCacheKey:
    """Which NWS gridpoint covers a coordinate. Grids change rarely, so this is cached for weeks."""

    lat: float
    lon: float

    def __str__(self) -> str:
        return f"{CACHE_VERSION}/nws/point/{self.lat:.4f},{self.lon:.4f}"


@dataclass(frozen=True)
class NWSStationsCacheKey:
    """Observation stations near a forecast grid point: geography, so cached for weeks."""

    office: str
    grid_x: int
    grid_y: int

    def __str__(self) -> str:
        return f"{CACHE_VERSION}/nws/stations/{self.office}/{self.grid_x}/{self.grid_y}"


@dataclass(frozen=True)
class NWSObservationsCacheKey:
    """Recent reports from one NWS observation station, shared by every place that uses it."""

    station_id: str
    # The last day or so of reports, always the latest; no date range

    def __str__(self) -> str:
        return f"{CACHE_VERSION}/nws/observations/{self.station_id}"


@dataclass(frozen=True)
class NDBCObservationsCacheKey:
    """NDBC buoy observations."""

    station_id: str
    # Recent observations, no date range needed (always latest)

    def __str__(self) -> str:
        return f"{CACHE_VERSION}/ndbc/observations/{self.station_id}"


# Union type for all source cache keys
SourceCacheKey = (
    TidesCacheKey
    | CurrentsCacheKey
    | WaterTempCacheKey
    | NWSForecastCacheKey
    | NWSPointCacheKey
    | NWSStationsCacheKey
    | NWSObservationsCacheKey
    | NDBCObservationsCacheKey
)


def source_key_to_cache_key(source_key: SourceCacheKey) -> str:
    """Convert a source cache key to a string path for S3."""
    return str(source_key)

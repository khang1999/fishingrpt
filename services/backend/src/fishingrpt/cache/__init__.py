"""Cache implementations."""

from fishingrpt.cache.base import Cache, CacheEntry, CacheKey
from fishingrpt.cache.local import LocalCache
from fishingrpt.cache.source_key import (
    CACHE_VERSION,
    CurrentsCacheKey,
    NDBCObservationsCacheKey,
    NWSForecastCacheKey,
    NWSObservationsCacheKey,
    NWSPointCacheKey,
    NWSStationsCacheKey,
    SourceCacheKey,
    TidesCacheKey,
    WaterTempCacheKey,
    source_key_to_cache_key,
)
from fishingrpt.config import get_settings


def create_cache() -> Cache:
    """The configured backend: local files in development, S3 when deployed."""
    if get_settings().cache_backend == "s3":
        from fishingrpt.cache.s3 import S3Cache

        return S3Cache()
    return LocalCache()


__all__ = [
    "CACHE_VERSION",
    "Cache",
    "CacheEntry",
    "CacheKey",
    "CurrentsCacheKey",
    "LocalCache",
    "NDBCObservationsCacheKey",
    "NWSForecastCacheKey",
    "NWSObservationsCacheKey",
    "NWSPointCacheKey",
    "NWSStationsCacheKey",
    "SourceCacheKey",
    "TidesCacheKey",
    "WaterTempCacheKey",
    "create_cache",
    "source_key_to_cache_key",
]

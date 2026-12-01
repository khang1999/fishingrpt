"""Source-keyed caching for provider data.

Provider responses are cached by their data source (station, grid point) rather than
by the place requesting them. This means two places using the same tide station share
one cached response.

Responses are normalized to UTC and consistent units before caching; they are converted
to place-specific formats (timezone, distance labels) during assembly.
"""

import asyncio
import dataclasses
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any, TypeVar, cast

from fishingrpt.cache import Cache, CacheKey
from fishingrpt.cache.source_key import SourceCacheKey
from fishingrpt.providers import ProviderError
from fishingrpt.services.memo import AsyncMemo

T = TypeVar("T")


@dataclass
class SourceCacheEntry:
    """A cached provider response with metadata."""

    data: Any
    fetched_at: datetime
    expires_at: datetime

    @property
    def is_fresh(self) -> bool:
        return datetime.now(UTC) < self.expires_at


@dataclass
class CachedResult[T]:
    """Result from the source cache with staleness information."""

    data: T
    fetched_at: datetime
    is_stale: bool = False


class SourceCache:
    """Persistent cache for provider responses, keyed by data source.

    Features:
    - In-process memo for request collapsing within a Lambda invocation
    - S3 persistence across invocations
    - Stale-while-revalidate: serves stale data while refreshing
    - Failure backoff: avoids hammering a failing provider
    """

    def __init__(
        self,
        cache: Cache,
        clock: Callable[[], datetime] = lambda: datetime.now(UTC),
        refresh_budget: float = 10.0,
        failure_backoff: float = 60.0,
        memo: AsyncMemo | None = None,
    ) -> None:
        self.cache = cache
        self.clock = clock
        self.refresh_budget = refresh_budget
        self.failure_backoff = timedelta(seconds=failure_backoff)
        self.memo = memo or AsyncMemo()
        # When each source may next be refreshed after a failure
        self._retry_after: dict[str, datetime] = {}

    def clear_memo(self) -> None:
        """Clear the in-process cache. Useful for tests that mock time."""
        self.memo._values.clear()
        self._retry_after.clear()

    def _cache_key(self, source_key: SourceCacheKey) -> CacheKey:
        """Convert a source key to the cache's key format."""
        key_str = str(source_key)
        parts = key_str.split("/")
        # namespace is provider (noaa, nws, ndbc), resource_id is the rest
        namespace = parts[1] if len(parts) > 1 else "unknown"
        resource_id = "/".join(parts[2:]) if len(parts) > 2 else key_str
        return CacheKey(namespace=namespace, resource_id=resource_id)

    async def get(
        self,
        source_key: SourceCacheKey,
        ttl_seconds: int,
        fetch: Callable[[], Awaitable[T]],
        stale_ttl_seconds: int = 86400,  # Keep stale data for a day
        decode: Callable[[Any], T] | None = None,
    ) -> CachedResult[T]:
        """Get data from cache or fetch from provider.

        Args:
            source_key: The source-specific cache key
            ttl_seconds: How long the data is considered fresh
            fetch: Async function to call the provider
            stale_ttl_seconds: How long to keep data for stale fallback
            decode: Rebuilds what `fetch` returns from its stored JSON. Needed whenever `fetch`
                returns anything but a dict: the cache holds JSON, so without it a cache hit
                would hand back plain dicts where a fresh fetch returned objects.

        Returns:
            CachedResult with the data and staleness information
        """
        # Collapse concurrent requests for the same source within this invocation
        return await self.memo.get(
            str(source_key),
            ttl_seconds,
            lambda: self._get_or_fetch(source_key, ttl_seconds, fetch, stale_ttl_seconds, decode),
        )

    async def _get_or_fetch(
        self,
        source_key: SourceCacheKey,
        ttl_seconds: int,
        fetch: Callable[[], Awaitable[T]],
        stale_ttl_seconds: int,
        decode: Callable[[Any], T] | None = None,
    ) -> CachedResult[T]:
        """Load from cache if fresh, otherwise fetch and cache."""
        now = self.clock()

        def revive(data: Any) -> T:
            return decode(data) if decode else cast(T, data)

        cache_key = self._cache_key(source_key)
        key_str = str(source_key)

        # Try to load from cache
        entry = await self.cache.get(cache_key)
        cached: SourceCacheEntry | None = None
        if entry:
            try:
                # An entry the decoder cannot read (an older format) is a miss, not an error
                cached = SourceCacheEntry(
                    data=revive(entry.data["data"]),
                    fetched_at=datetime.fromisoformat(entry.data["fetched_at"]),
                    expires_at=datetime.fromisoformat(entry.data["expires_at"]),
                )
            except (KeyError, TypeError, ValueError):
                cached = None

        # Return fresh cached data
        if cached and cached.expires_at > now:
            return CachedResult(data=cast(T, cached.data), fetched_at=cached.fetched_at)

        # Check if we're in backoff after a failure
        retry_after = self._retry_after.get(key_str)
        if retry_after and now < retry_after:
            if cached:
                return CachedResult(
                    data=cast(T, cached.data), fetched_at=cached.fetched_at, is_stale=True
                )
            raise ProviderError(
                "source_cache", f"Source {key_str} is in backoff and no cached data"
            )

        # Fetch from provider
        try:
            async with asyncio.timeout(self.refresh_budget):
                data = await fetch()
        except (ProviderError, TimeoutError) as e:
            self._retry_after[key_str] = now + self.failure_backoff
            if cached:
                return CachedResult(
                    data=cast(T, cached.data), fetched_at=cached.fetched_at, is_stale=True
                )
            if isinstance(e, ProviderError):
                raise
            raise ProviderError("source_cache", f"Fetch timed out for {key_str}") from e

        # Clear backoff on success
        self._retry_after.pop(key_str, None)

        # Cache the result
        expires_at = now + timedelta(seconds=ttl_seconds)
        payload = {
            "data": data if isinstance(data, dict) else _serialize(data),
            "fetched_at": now.isoformat(),
            "expires_at": expires_at.isoformat(),
        }
        await self.cache.set(cache_key, payload, stale_ttl_seconds)

        return CachedResult(data=data, fetched_at=now)


def _serialize(obj: Any) -> Any:
    """Serialize Pydantic models and other objects to JSON-compatible dicts."""
    if hasattr(obj, "model_dump"):
        return obj.model_dump(mode="json", by_alias=True)
    if dataclasses.is_dataclass(obj) and not isinstance(obj, type):
        return {f.name: _serialize(getattr(obj, f.name)) for f in dataclasses.fields(obj)}
    if isinstance(obj, list):
        return [_serialize(item) for item in obj]
    if isinstance(obj, dict):
        return {k: _serialize(v) for k, v in obj.items()}
    if isinstance(obj, datetime):
        return obj.isoformat()
    return obj

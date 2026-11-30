"""Base cache interface."""

from abc import ABC, abstractmethod
from dataclasses import dataclass
from datetime import datetime
from typing import Any


@dataclass
class CacheKey:
    """Cache key with namespace and identifier."""

    namespace: str  # e.g., "tides", "weather", "astronomy"
    resource_id: str  # e.g., station ID, grid ID, coordinate hash
    date_range: str | None = None  # e.g., "2026-11-30_2026-12-07"

    def __str__(self) -> str:
        parts = [self.namespace, self.resource_id]
        if self.date_range:
            parts.append(self.date_range)
        return "/".join(parts)


@dataclass
class CacheEntry:
    """Cached data with metadata."""

    key: CacheKey
    data: Any
    fetched_at: datetime
    expires_at: datetime

    @property
    def is_expired(self) -> bool:
        return datetime.now(self.fetched_at.tzinfo) > self.expires_at


class Cache(ABC):
    """Abstract cache interface."""

    @abstractmethod
    async def get(self, key: CacheKey) -> CacheEntry | None:
        """Get cached entry."""
        ...

    @abstractmethod
    async def set(self, key: CacheKey, data: Any, ttl_seconds: int) -> None:
        """Set cache entry."""
        ...

    @abstractmethod
    async def delete(self, key: CacheKey) -> None:
        """Delete cache entry."""
        ...

    @abstractmethod
    async def exists(self, key: CacheKey) -> bool:
        """Check if key exists."""
        ...

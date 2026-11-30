"""Local filesystem cache for development."""

import json
from datetime import datetime, timezone, timedelta
from pathlib import Path
from typing import Any

from fishingrpt.cache.base import Cache, CacheKey, CacheEntry
from fishingrpt.config import get_settings


class LocalCache(Cache):
    """Local filesystem cache implementation."""

    def __init__(self, cache_dir: str | None = None):
        settings = get_settings()
        self.cache_dir = Path(cache_dir or settings.cache_dir)
        self.cache_dir.mkdir(parents=True, exist_ok=True)

    def _key_to_path(self, key: CacheKey) -> Path:
        """Convert cache key to file path."""
        safe_key = str(key).replace("/", "_")
        return self.cache_dir / f"{safe_key}.json"

    async def get(self, key: CacheKey) -> CacheEntry | None:
        """Get cached entry from filesystem."""
        path = self._key_to_path(key)
        if not path.exists():
            return None

        try:
            content = json.loads(path.read_text())
            entry = CacheEntry(
                key=key,
                data=content["data"],
                fetched_at=datetime.fromisoformat(content["fetched_at"]),
                expires_at=datetime.fromisoformat(content["expires_at"]),
            )
            return entry
        except (json.JSONDecodeError, KeyError):
            # Corrupted cache file
            path.unlink(missing_ok=True)
            return None

    async def set(self, key: CacheKey, data: Any, ttl_seconds: int) -> None:
        """Write cache entry to filesystem."""
        path = self._key_to_path(key)
        now = datetime.now(timezone.utc)

        content = {
            "data": data,
            "fetched_at": now.isoformat(),
            "expires_at": (now + timedelta(seconds=ttl_seconds)).isoformat(),
        }

        path.write_text(json.dumps(content, default=str, indent=2))

    async def delete(self, key: CacheKey) -> None:
        """Delete cache entry."""
        path = self._key_to_path(key)
        path.unlink(missing_ok=True)

    async def exists(self, key: CacheKey) -> bool:
        """Check if cache entry exists."""
        return self._key_to_path(key).exists()

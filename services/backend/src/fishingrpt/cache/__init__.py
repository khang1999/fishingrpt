"""Cache implementations."""

from fishingrpt.cache.base import Cache, CacheKey
from fishingrpt.cache.local import LocalCache

__all__ = ["Cache", "CacheKey", "LocalCache"]

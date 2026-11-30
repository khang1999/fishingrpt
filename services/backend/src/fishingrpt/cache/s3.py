"""S3 cache for production."""

import json
from datetime import datetime, timezone, timedelta
from typing import Any

from fishingrpt.cache.base import Cache, CacheKey, CacheEntry
from fishingrpt.config import get_settings


class S3Cache(Cache):
    """S3-backed cache implementation for production."""

    def __init__(self, bucket: str | None = None, prefix: str | None = None):
        settings = get_settings()
        self.bucket = bucket or settings.s3_bucket
        self.prefix = prefix or settings.s3_prefix
        self._client = None

    @property
    def client(self):
        """Lazy-load boto3 client."""
        if self._client is None:
            import boto3
            self._client = boto3.client("s3")
        return self._client

    def _key_to_s3_key(self, key: CacheKey) -> str:
        """Convert cache key to S3 object key."""
        return f"{self.prefix}/{key}.json"

    async def get(self, key: CacheKey) -> CacheEntry | None:
        """Get cached entry from S3."""
        s3_key = self._key_to_s3_key(key)

        try:
            response = self.client.get_object(Bucket=self.bucket, Key=s3_key)
            content = json.loads(response["Body"].read().decode("utf-8"))

            return CacheEntry(
                key=key,
                data=content["data"],
                fetched_at=datetime.fromisoformat(content["fetched_at"]),
                expires_at=datetime.fromisoformat(content["expires_at"]),
            )
        except self.client.exceptions.NoSuchKey:
            return None
        except Exception:
            return None

    async def set(self, key: CacheKey, data: Any, ttl_seconds: int) -> None:
        """Write cache entry to S3."""
        s3_key = self._key_to_s3_key(key)
        now = datetime.now(timezone.utc)

        content = {
            "data": data,
            "fetched_at": now.isoformat(),
            "expires_at": (now + timedelta(seconds=ttl_seconds)).isoformat(),
        }

        self.client.put_object(
            Bucket=self.bucket,
            Key=s3_key,
            Body=json.dumps(content, default=str),
            ContentType="application/json",
        )

    async def delete(self, key: CacheKey) -> None:
        """Delete cache entry from S3."""
        s3_key = self._key_to_s3_key(key)
        try:
            self.client.delete_object(Bucket=self.bucket, Key=s3_key)
        except Exception:
            pass

    async def exists(self, key: CacheKey) -> bool:
        """Check if cache entry exists in S3."""
        s3_key = self._key_to_s3_key(key)
        try:
            self.client.head_object(Bucket=self.bucket, Key=s3_key)
            return True
        except Exception:
            return False

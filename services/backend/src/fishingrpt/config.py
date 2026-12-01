"""Application configuration."""

from functools import lru_cache
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_prefix="FISHINGRPT_",
        env_file=".env",
        env_file_encoding="utf-8",
    )

    # Environment
    environment: Literal["development", "staging", "production"] = "development"
    debug: bool = False

    # API
    api_prefix: str = "/v1"
    api_title: str = "Fishing Report API"
    api_version: str = "0.1.0"

    # Cache
    cache_backend: Literal["local", "s3"] = "local"
    cache_dir: str = ".cache"
    s3_bucket: str = ""
    s3_prefix: str = "cache"

    # Publish operational metrics (CloudWatch EMF lines); on in Lambda, off locally
    emit_metrics: bool = False

    # Provider timeout (seconds) for one request
    provider_timeout: float = 8.0
    # Longest a dataset refresh may take in all (seconds), however many provider requests it
    # makes. Past this, the cached copy is served as stale, or the request fails. Kept well
    # under the Lambda and API Gateway limits so a slow provider cannot tie up the function.
    refresh_budget: float = 10.0
    # After a failed refresh, how long (seconds) to serve stale or fail at once instead of
    # asking the provider again, so an outage is not met with a request per visitor
    failure_backoff: int = 60

    # How long each dataset counts as current (seconds). Past this it is refetched,
    # and if the provider then fails the cached copy is served as stale.
    ttl_tides: int = 86400
    ttl_astronomy: int = 86400
    ttl_weather: int = 3600
    ttl_water: int = 1800
    # Which NWS grid covers a place; a fact about geography, not a forecast
    ttl_nws_point: int = 30 * 86400


@lru_cache
def get_settings() -> Settings:
    """Get cached settings instance."""
    return Settings()

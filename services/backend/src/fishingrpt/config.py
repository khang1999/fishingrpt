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

    # Provider timeouts (seconds)
    provider_timeout: float = 30.0
    provider_retries: int = 3

    # Cache TTLs (seconds)
    cache_ttl_weather: int = 1800  # 30 minutes
    cache_ttl_tides: int = 2592000  # 30 days
    cache_ttl_astronomy: int = 31536000  # 1 year
    cache_ttl_locations: int = 2592000  # 30 days


@lru_cache
def get_settings() -> Settings:
    """Get cached settings instance."""
    return Settings()

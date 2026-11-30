"""Base provider interface."""

from abc import ABC, abstractmethod
from typing import Any

import httpx

from fishingrpt.config import get_settings


class ProviderError(Exception):
    """Error from a data provider."""

    def __init__(self, provider: str, message: str, recoverable: bool = True):
        self.provider = provider
        self.message = message
        self.recoverable = recoverable
        super().__init__(f"{provider}: {message}")


class Provider(ABC):
    """Base class for data providers."""

    name: str = "base"

    def __init__(self) -> None:
        self.settings = get_settings()
        self._client: httpx.AsyncClient | None = None

    @property
    def client(self) -> httpx.AsyncClient:
        """Get or create HTTP client."""
        if self._client is None:
            self._client = httpx.AsyncClient(
                timeout=self.settings.provider_timeout,
                headers={"User-Agent": "FishingReport/0.1 (contact@fishingrpt.com)"},
            )
        return self._client

    async def close(self) -> None:
        """Close HTTP client."""
        if self._client:
            await self._client.aclose()
            self._client = None

    @abstractmethod
    async def fetch(self, *args: Any, **kwargs: Any) -> Any:
        """Fetch data from provider."""
        ...

    async def _request(
        self,
        method: str,
        url: str,
        **kwargs: Any,
    ) -> httpx.Response:
        """Make HTTP request with error handling."""
        try:
            response = await self.client.request(method, url, **kwargs)
            response.raise_for_status()
            return response
        except httpx.TimeoutException as e:
            raise ProviderError(self.name, f"Request timed out: {e}", recoverable=True)
        except httpx.HTTPStatusError as e:
            recoverable = e.response.status_code >= 500
            raise ProviderError(
                self.name,
                f"HTTP {e.response.status_code}: {e.response.text[:200]}",
                recoverable=recoverable,
            )
        except httpx.RequestError as e:
            raise ProviderError(self.name, f"Request failed: {e}", recoverable=True)

"""Shared HTTP behavior for data providers."""

from typing import Any

import httpx

from fishingrpt.config import get_settings


class ProviderError(Exception):
    """A provider could not supply data: unreachable, rejected the request, or returned none."""

    def __init__(self, provider: str, message: str):
        self.provider = provider
        self.message = message
        super().__init__(f"{provider}: {message}")


class Provider:
    """Base for providers. Pass `client` to share a connection pool or inject a test transport."""

    name: str = "base"

    def __init__(self, client: httpx.AsyncClient | None = None) -> None:
        self._client = client

    @property
    def client(self) -> httpx.AsyncClient:
        if self._client is None:
            self._client = httpx.AsyncClient(
                timeout=get_settings().provider_timeout,
                headers={"User-Agent": "FishingReport/0.1 (contact@fishingrpt.com)"},
                follow_redirects=True,
            )
        return self._client

    async def _get(self, url: str, **kwargs: Any) -> httpx.Response:
        try:
            response = await self.client.get(url, **kwargs)
            response.raise_for_status()
            return response
        except httpx.TimeoutException as e:
            raise ProviderError(self.name, f"request timed out: {e}") from e
        except httpx.HTTPStatusError as e:
            raise ProviderError(
                self.name, f"HTTP {e.response.status_code}: {e.response.text[:200]}"
            ) from e
        except httpx.RequestError as e:
            raise ProviderError(self.name, f"request failed: {e}") from e

"""Shared HTTP behavior for data providers."""

import time
from collections.abc import Callable
from typing import Any

import httpx

from fishingrpt.config import get_settings
from fishingrpt.metrics import emit


class ProviderError(Exception):
    """A provider could not supply data: unreachable, rejected the request, or returned none."""

    def __init__(self, provider: str, message: str):
        self.provider = provider
        self.message = message
        super().__init__(f"{provider}: {message}")
        emit("ProviderError", provider=provider)


class Provider:
    """Base for providers. Pass `client` to share a connection pool or inject a test transport."""

    name: str = "base"

    # After a timeout, a refused connection or a 5xx, calls fail at once for this long
    # instead of each waiting out the timeout again. One provider failing then costs the
    # API a single slow request, not one per visitor.
    down_seconds = 30.0

    def __init__(
        self,
        client: httpx.AsyncClient | None = None,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self._client = client
        self._clock = clock
        self._down_until = 0.0

    def _mark_down(self) -> None:
        self._down_until = self._clock() + self.down_seconds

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
        if self._clock() < self._down_until:
            raise ProviderError(self.name, "not responding; not asking again yet")
        try:
            response = await self.client.get(url, **kwargs)
            response.raise_for_status()
            return response
        except httpx.TimeoutException as e:
            self._mark_down()
            raise ProviderError(self.name, f"request timed out: {e}") from e
        except httpx.HTTPStatusError as e:
            # A 4xx is about this request (an unknown station, say); a 5xx is the provider
            if e.response.status_code >= 500:
                self._mark_down()
            raise ProviderError(
                self.name, f"HTTP {e.response.status_code}: {e.response.text[:200]}"
            ) from e
        except httpx.RequestError as e:
            self._mark_down()
            raise ProviderError(self.name, f"request failed: {e}") from e

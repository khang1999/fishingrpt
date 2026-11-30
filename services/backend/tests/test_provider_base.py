"""A failing provider is not asked again straight away."""

import httpx
import pytest

from fishingrpt.providers import ProviderError
from fishingrpt.providers.base import Provider


class Clock:
    def __init__(self) -> None:
        self.now = 1000.0

    def __call__(self) -> float:
        return self.now


def provider(handler: httpx.MockTransport, clock: Clock) -> tuple[Provider, list[int]]:
    calls: list[int] = []

    def counting(request: httpx.Request) -> httpx.Response:
        calls.append(1)
        return handler.handler(request)  # type: ignore[attr-defined,no-any-return]

    client = httpx.AsyncClient(transport=httpx.MockTransport(counting))
    return Provider(client, clock=clock), calls


async def test_a_timeout_stops_further_calls_for_a_while() -> None:
    def slow(request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("slow", request=request)

    clock = Clock()
    p, calls = provider(httpx.MockTransport(slow), clock)
    for _ in range(3):
        with pytest.raises(ProviderError):
            await p._get("https://example.test/a")
    assert len(calls) == 1
    clock.now += 31
    with pytest.raises(ProviderError):
        await p._get("https://example.test/a")
    assert len(calls) == 2


async def test_a_server_error_stops_further_calls_but_a_client_error_does_not() -> None:
    status = {"code": 503}

    def respond(request: httpx.Request) -> httpx.Response:
        return httpx.Response(status["code"], text="x")

    clock = Clock()
    p, calls = provider(httpx.MockTransport(respond), clock)
    for _ in range(2):
        with pytest.raises(ProviderError):
            await p._get("https://example.test/a")
    assert len(calls) == 1

    status["code"] = 404
    clock.now += 31
    for _ in range(2):
        with pytest.raises(ProviderError):
            await p._get("https://example.test/a")
    assert len(calls) == 3  # both 404s went through


async def test_a_healthy_provider_is_always_asked() -> None:
    clock = Clock()
    p, calls = provider(httpx.MockTransport(lambda r: httpx.Response(200, json={})), clock)
    for _ in range(3):
        await p._get("https://example.test/a")
    assert len(calls) == 3

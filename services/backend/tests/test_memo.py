"""Shared provider results: reuse while fresh, one fetch for concurrent callers, no stored failures."""

import asyncio

from fishingrpt.services.memo import AsyncMemo


class Clock:
    def __init__(self) -> None:
        self.now = 0.0

    def __call__(self) -> float:
        return self.now


async def test_reuses_a_value_until_it_expires() -> None:
    clock = Clock()
    memo = AsyncMemo(clock=clock)
    calls = 0

    async def fetch() -> int:
        nonlocal calls
        calls += 1
        return calls

    assert await memo.get("k", 10, fetch) == 1
    clock.now = 9
    assert await memo.get("k", 10, fetch) == 1
    clock.now = 11
    assert await memo.get("k", 10, fetch) == 2


async def test_concurrent_callers_share_one_fetch() -> None:
    memo = AsyncMemo()
    calls = 0
    release = asyncio.Event()

    async def fetch() -> str:
        nonlocal calls
        calls += 1
        await release.wait()
        return "value"

    tasks = [asyncio.create_task(memo.get("k", 0, fetch)) for _ in range(5)]
    await asyncio.sleep(0)
    release.set()
    assert await asyncio.gather(*tasks) == ["value"] * 5
    assert calls == 1


async def test_failures_reach_every_waiter_and_are_not_stored() -> None:
    memo = AsyncMemo()
    calls = 0
    release = asyncio.Event()

    async def failing() -> str:
        nonlocal calls
        calls += 1
        await release.wait()
        raise RuntimeError("provider down")

    tasks = [asyncio.create_task(memo.get("k", 60, failing)) for _ in range(3)]
    await asyncio.sleep(0)
    release.set()
    results = await asyncio.gather(*tasks, return_exceptions=True)
    assert all(isinstance(r, RuntimeError) for r in results)
    assert calls == 1

    async def working() -> str:
        return "ok"

    assert await memo.get("k", 60, working) == "ok"


async def test_evicts_the_oldest_entries() -> None:
    memo = AsyncMemo(max_entries=2)

    async def value(v: int) -> int:
        return v

    for i in range(3):
        await memo.get(i, 60, lambda i=i: value(i))  # type: ignore[misc]

    async def refetched() -> int:
        return -1

    assert await memo.get(0, 60, refetched) == -1
    assert await memo.get(2, 60, refetched) == 2

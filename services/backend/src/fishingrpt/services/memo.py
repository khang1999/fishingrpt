"""Shares results between requests handled by one process.

Spots near each other often use the same station, so a provider result is reused
for every spot that asks for it while it is fresh. Concurrent callers with the same
key wait for a single fetch instead of each calling the provider. Failures are
never stored: every waiter sees the error and the next call tries again.

This complements the S3 dataset cache, which is shared across Lambda instances
but keyed by spot.
"""

import asyncio
import time
from collections import OrderedDict
from collections.abc import Awaitable, Callable, Hashable
from typing import Any, TypeVar

R = TypeVar("R")


class AsyncMemo:
    def __init__(self, max_entries: int = 256, clock: Callable[[], float] = time.monotonic) -> None:
        self._max_entries = max_entries
        self._clock = clock
        self._values: OrderedDict[Hashable, tuple[float, Any]] = OrderedDict()
        # Futures belong to the event loop that created them; Lambda may run each
        # invocation in a new loop, so a future from another loop is ignored
        self._inflight: dict[Hashable, tuple[asyncio.AbstractEventLoop, asyncio.Future[Any]]] = {}

    async def get(self, key: Hashable, ttl: float, fetch: Callable[[], Awaitable[R]]) -> R:
        """The fresh stored value for `key`, or the result of one shared `fetch`.

        With `ttl` of 0 nothing is stored and only concurrent calls are shared.
        """
        stored = self._values.get(key)
        if stored is not None and stored[0] > self._clock():
            value: R = stored[1]
            return value

        loop = asyncio.get_running_loop()
        pending = self._inflight.get(key)
        if pending is not None and pending[0] is loop and not pending[1].done():
            shared: R = await asyncio.shield(pending[1])
            return shared

        future: asyncio.Future[Any] = loop.create_future()
        self._inflight[key] = (loop, future)
        try:
            result = await fetch()
        except asyncio.CancelledError:
            future.cancel()
            raise
        except BaseException as e:
            future.set_exception(e)
            # Retrieved here so an unawaited future does not log a warning
            future.exception()
            raise
        else:
            future.set_result(result)
            if ttl > 0:
                self._values[key] = (self._clock() + ttl, result)
                self._values.move_to_end(key)
                while len(self._values) > self._max_entries:
                    self._values.popitem(last=False)
            return result
        finally:
            if self._inflight.get(key, (None, None))[1] is future:
                del self._inflight[key]

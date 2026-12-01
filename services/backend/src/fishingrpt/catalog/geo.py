"""Distances and nearest-neighbour lookup over station lists."""

from __future__ import annotations

import math
from collections import defaultdict
from collections.abc import Callable, Iterable

EARTH_KM = 6371.0


def distance_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    p1, p2 = math.radians(lat1), math.radians(lat2)
    a = math.sin((p2 - p1) / 2) ** 2 + (
        math.cos(p1) * math.cos(p2) * math.sin(math.radians(lon2 - lon1) / 2) ** 2
    )
    return 2 * EARTH_KM * math.asin(math.sqrt(a))


class GridIndex[T]:
    """Buckets points in 0.5 degree cells so a radius query touches a handful of cells."""

    CELL = 0.5

    def __init__(self, items: Iterable[T], lat_lon: Callable[[T], tuple[float, float]]) -> None:
        self._cells: dict[tuple[int, int], list[T]] = defaultdict(list)
        self._pos = lat_lon
        for item in items:
            lat, lon = lat_lon(item)
            self._cells[self._key(lat, lon)].append(item)

    def _key(self, lat: float, lon: float) -> tuple[int, int]:
        return (math.floor(lat / self.CELL), math.floor(lon / self.CELL))

    def within(self, lat: float, lon: float, radius_km: float) -> list[tuple[float, T]]:
        """Items within radius, nearest first, with their distance."""
        dlat = radius_km / 111.0
        dlon = radius_km / max(111.0 * math.cos(math.radians(lat)), 1.0)
        lo, hi = self._key(lat - dlat, lon - dlon), self._key(lat + dlat, lon + dlon)
        found: list[tuple[float, T]] = []
        for i in range(lo[0], hi[0] + 1):
            for j in range(lo[1], hi[1] + 1):
                for item in self._cells.get((i, j), ()):
                    ilat, ilon = self._pos(item)
                    d = distance_km(lat, lon, ilat, ilon)
                    if d <= radius_km:
                        found.append((d, item))
        found.sort(key=lambda pair: pair[0])
        return found

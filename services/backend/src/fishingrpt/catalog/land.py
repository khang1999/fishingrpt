"""Land-crossing signal from Natural Earth 1:10m land polygons (public domain).

A straight line from a place to a station that runs over land suggests the two sit on
different bodies of water (ocean side versus bay side of a barrier island, either side of a
peninsula). It is a signal, not proof: the polygons are generalised, narrow spits can be
missing, and tides can still correlate across a thin barrier. The matcher lowers confidence
by one level for it; it never decides alone.
"""

from __future__ import annotations

import math
import zipfile
from pathlib import Path

# Both ends of a line are at the shore; ignore this much of each end so generalised polygons
# that put a pier or inlet mouth a few hundred metres inland do not count as a crossing.
ENDPOINT_TRIM_KM = 1.0
# Crossing shorter than this is polygon noise, not a barrier
MIN_CROSSING_KM = 1.2


class LandIndex:
    """Samples points along a line against prepared polygons (an exact intersection with the
    continent-sized polygon is far too slow for ~100k candidate lines)."""

    STEP_KM = 0.25

    def __init__(self, zip_path: Path) -> None:
        import io

        import shapefile  # pyshp
        import shapely
        from shapely import STRtree
        from shapely.geometry import shape

        with zipfile.ZipFile(zip_path) as z:
            names = {Path(n).suffix: n for n in z.namelist()}
            reader = shapefile.Reader(
                shp=io.BytesIO(z.read(names[".shp"])),
                shx=io.BytesIO(z.read(names[".shx"])),
                dbf=io.BytesIO(z.read(names[".dbf"])),
            )
            self._polys = [shape(s.__geo_interface__) for s in reader.shapes()]
        for poly in self._polys:
            shapely.prepare(poly)
        self._tree = STRtree(self._polys)

    def crossing_km(self, lat1: float, lon1: float, lat2: float, lon2: float) -> float:
        """Kilometres of the straight line between two points that lie over land."""
        import numpy as np
        import shapely
        from shapely.geometry import box

        dy = (lat2 - lat1) * 111.0
        dx = (lon2 - lon1) * 111.0 * math.cos(math.radians(lat1))
        total = math.hypot(dx, dy)
        if total <= 2 * ENDPOINT_TRIM_KM:
            return 0.0
        n = max(int((total - 2 * ENDPOINT_TRIM_KM) / self.STEP_KM), 2)
        t = np.linspace(ENDPOINT_TRIM_KM / total, 1 - ENDPOINT_TRIM_KM / total, n)
        xs, ys = lon1 + (lon2 - lon1) * t, lat1 + (lat2 - lat1) * t
        hit = np.zeros(n, dtype=bool)
        bounds = box(min(xs), min(ys), max(xs), max(ys))
        for i in self._tree.query(bounds):
            hit |= shapely.contains_xy(self._polys[int(i)], xs, ys)
        km = float(hit.sum()) * (total - 2 * ENDPOINT_TRIM_KM) / n
        return km if km >= MIN_CROSSING_KM else 0.0

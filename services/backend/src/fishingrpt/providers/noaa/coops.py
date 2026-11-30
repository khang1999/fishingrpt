"""NOAA CO-OPS: tide predictions, current predictions and water temperature.

All requests use metric units and GMT, so heights are meters and times UTC.
"""

import math
from datetime import UTC, datetime, timedelta
from typing import Any

from fishingrpt.models import CurrentEvent, TemperatureReading, TideCurve, TideData, TideEvent
from fishingrpt.providers.base import Provider, ProviderError

DATAGETTER = "https://api.tidesandcurrents.noaa.gov/api/prod/datagetter"
CURVE_INTERVAL_MINUTES = 10


def _time(value: str) -> datetime:
    """CO-OPS GMT timestamps look like "2026-11-30 04:36"."""
    return datetime.strptime(value, "%Y-%m-%d %H:%M").replace(tzinfo=UTC)


def parse_events(payload: dict[str, Any]) -> list[TideEvent]:
    return [
        TideEvent(
            time=_time(p["t"]), type="high" if p["type"] == "H" else "low", height_m=float(p["v"])
        )
        for p in payload.get("predictions", [])
    ]


def parse_curve(payload: dict[str, Any]) -> TideCurve:
    points = payload.get("predictions", [])
    if not points:
        raise ValueError("no predictions")
    return TideCurve(
        start=_time(points[0]["t"]),
        interval_minutes=CURVE_INTERVAL_MINUTES,
        heights_m=[round(float(p["v"]), 3) for p in points],
    )


def curve_from_events(events: list[TideEvent], start: datetime, end: datetime) -> TideCurve:
    """Cosine interpolation between highs and lows, the usual curve for subordinate stations,
    which CO-OPS predicts only at high and low water."""
    step = timedelta(minutes=CURVE_INTERVAL_MINUTES)
    first = max(start, events[0].time)
    first += (start - first) % step  # keep samples on the step grid from `start`
    heights: list[float] = []
    t = first
    i = 0
    while t <= min(end, events[-1].time):
        while i + 1 < len(events) - 1 and events[i + 1].time <= t:
            i += 1
        a, b = events[i], events[i + 1]
        f = (t - a.time) / (b.time - a.time)
        h = a.height_m + (b.height_m - a.height_m) * (1 - math.cos(math.pi * f)) / 2
        heights.append(round(h, 3))
        t += step
    return TideCurve(start=first, interval_minutes=CURVE_INTERVAL_MINUTES, heights_m=heights)


def parse_currents(payload: dict[str, Any]) -> list[CurrentEvent]:
    """Velocities arrive in cm/s, negative on the ebb."""
    events: list[CurrentEvent] = []
    for p in payload.get("current_predictions", {}).get("cp", []):
        kind = p["Type"]
        speed = abs(float(p["Velocity_Major"])) / 100
        if kind == "slack":
            events.append(
                CurrentEvent(time=_time(p["Time"]), type="slack", speed_ms=0, direction_to_deg=None)
            )
        elif kind in ("flood", "ebb"):
            direction = p["meanFloodDir"] if kind == "flood" else p["meanEbbDir"]
            events.append(
                CurrentEvent(
                    time=_time(p["Time"]),
                    type="max-flood" if kind == "flood" else "max-ebb",
                    speed_ms=round(speed, 2),
                    direction_to_deg=None if direction is None else float(direction),
                )
            )
    return events


def parse_temperatures(payload: dict[str, Any]) -> list[TemperatureReading]:
    return [
        TemperatureReading(time=_time(p["t"]), value_c=float(p["v"]))
        for p in payload.get("data", [])
        if p.get("v") not in (None, "")
    ]


class CoopsProvider(Provider):
    name = "NOAA CO-OPS"

    async def _query(self, params: dict[str, Any]) -> dict[str, Any]:
        response = await self._get(
            DATAGETTER,
            params={
                "units": "metric",
                "time_zone": "gmt",
                "format": "json",
                "application": "fishingrpt",
                **params,
            },
        )
        payload: dict[str, Any] = response.json()
        if "error" in payload:
            raise ProviderError(self.name, payload["error"].get("message", "no data"))
        return payload

    async def tides(self, station_id: str, start: datetime, end: datetime) -> TideData:
        window = {
            "product": "predictions",
            "station": station_id,
            "datum": "MLLW",
            # One extra day on each side so the curve and preceding intervals cover the window edges
            "begin_date": (start - timedelta(days=1)).strftime("%Y%m%d"),
            "end_date": (end + timedelta(days=1)).strftime("%Y%m%d"),
        }
        events = parse_events(await self._query({**window, "interval": "hilo"}))
        if len(events) < 2:
            raise ProviderError(self.name, f"no high and low predictions for {station_id}")
        try:
            curve = parse_curve(
                await self._query({**window, "interval": str(CURVE_INTERVAL_MINUTES)})
            )
        except (ProviderError, ValueError):
            curve = curve_from_events(
                events, start - timedelta(hours=12), end + timedelta(hours=12)
            )
        return TideData(curve=curve, events=events)

    async def currents(
        self, station_id: str, bin_: int | None, start: datetime, end: datetime
    ) -> list[CurrentEvent]:
        params = {
            "product": "currents_predictions",
            "station": station_id,
            "interval": "MAX_SLACK",
            "begin_date": start.strftime("%Y%m%d"),
            "end_date": end.strftime("%Y%m%d"),
        }
        if bin_ is not None:
            params["bin"] = str(bin_)
        return parse_currents(await self._query(params))

    async def water_temperature(self, station_id: str, hours: int = 26) -> list[TemperatureReading]:
        payload = await self._query(
            {
                "product": "water_temperature",
                "station": station_id,
                "range": str(hours),
                "interval": "h",
            }
        )
        return parse_temperatures(payload)

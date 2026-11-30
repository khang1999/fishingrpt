"""Tide predictions. Heights are meters above MLLW."""

from typing import Literal

from fishingrpt.models.base import CamelModel, Instant


class TideEvent(CamelModel):
    time: Instant
    type: Literal["high", "low"]
    height_m: float


class TideCurve(CamelModel):
    """Evenly sampled predicted water level."""

    start: Instant
    interval_minutes: int
    heights_m: list[float]


class TideData(CamelModel):
    datum: Literal["MLLW"] = "MLLW"
    curve: TideCurve
    events: list[TideEvent]

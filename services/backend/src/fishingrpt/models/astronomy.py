"""Sun, moon and solunar periods. Periods are astronomical, with no rating of fish activity."""

from typing import Literal

from fishingrpt.models.base import CamelModel, Instant, LocalDate

MoonPhaseName = Literal[
    "new-moon",
    "waxing-crescent",
    "first-quarter",
    "waxing-gibbous",
    "full-moon",
    "waning-gibbous",
    "last-quarter",
    "waning-crescent",
]

SolunarEvent = Literal["moon-transit", "moon-opposite-transit", "moonrise", "moonset"]


class DailyAstronomy(CamelModel):
    date: LocalDate
    first_light: Instant | None
    sunrise: Instant | None
    sunset: Instant | None
    last_light: Instant | None
    moonrise: Instant | None
    moonset: Instant | None
    moon_transit: Instant | None
    moon_opposite_transit: Instant | None
    moon_phase_angle: float
    moon_phase: MoonPhaseName
    moon_illumination: float


class SolunarPeriod(CamelModel):
    type: Literal["major", "minor"]
    start: Instant
    end: Instant
    event: SolunarEvent
    event_time: Instant


class AstronomyData(CamelModel):
    days: list[DailyAstronomy]
    solunar: list[SolunarPeriod]

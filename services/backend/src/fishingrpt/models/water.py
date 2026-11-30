"""Water conditions. Each part is null when no station reports it for the location."""

from typing import Literal

from fishingrpt.models.base import CamelModel, Instant
from fishingrpt.models.common import DataSource


class Measured[T](CamelModel):
    value: T
    time: Instant
    source: DataSource


class TemperatureReading(CamelModel):
    time: Instant
    value_c: float


class WaterTemperature(CamelModel):
    latest: Measured[float]
    recent: list[TemperatureReading]
    """Oldest first."""


class CurrentEvent(CamelModel):
    time: Instant
    type: Literal["slack", "max-flood", "max-ebb"]
    speed_ms: float
    direction_to_deg: float | None


class TidalCurrents(CamelModel):
    source: DataSource
    events: list[CurrentEvent]


class Waves(CamelModel):
    height_m: float
    period_s: float
    from_deg: float | None


class WaterData(CamelModel):
    temperature: WaterTemperature | None
    currents: TidalCurrents | None
    waves: Measured[Waves] | None
    salinity_psu: Measured[float] | None

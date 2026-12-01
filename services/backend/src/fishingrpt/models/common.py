"""Dataset envelope shared by every forecast endpoint (frontend lib/types/forecast.ts)."""

from typing import Annotated, Literal

from pydantic import Field

from fishingrpt.models.base import CamelModel, Instant

MeasurementKind = Literal["observed", "forecast", "predicted", "calculated"]


class DataSource(CamelModel):
    provider: str
    station_id: str | None
    station_name: str | None
    kind: MeasurementKind
    is_nearby_station: bool
    distance_km: float | None
    # How well the station represents the place; None for calculated and grid-point data
    confidence: Annotated[
        Literal["high", "medium"] | None, Field(exclude_if=lambda v: v is None)
    ] = None


class DatasetMeta(CamelModel):
    fetched_at: Instant
    expires_at: Instant
    sources: list[DataSource]
    is_demonstration: bool = False


class DatasetAvailable[T](CamelModel):
    status: Literal["available", "stale"]
    meta: DatasetMeta
    data: T


class DatasetUnavailable(CamelModel):
    """The location has no provider for this dataset; the report says so instead of erroring."""

    status: Literal["unavailable"] = "unavailable"
    reason: str

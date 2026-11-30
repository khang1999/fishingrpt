"""Shared model configuration and field types for the frontend contract."""

from datetime import UTC, datetime
from typing import Annotated

from pydantic import AfterValidator, BaseModel, ConfigDict, PlainSerializer
from pydantic.alias_generators import to_camel


class CamelModel(BaseModel):
    """Snake_case in Python, camelCase on the wire, and no unknown fields either way."""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, extra="forbid")


def _to_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        raise ValueError("instants must carry a timezone")
    return value.astimezone(UTC)


Instant = Annotated[
    datetime,
    AfterValidator(_to_utc),
    PlainSerializer(lambda v: v.strftime("%Y-%m-%dT%H:%M:%SZ"), return_type=str),
]
"""A UTC instant, serialized as "2026-11-30T11:57:00Z"."""

LocalDate = Annotated[str, AfterValidator(lambda v: datetime.strptime(v, "%Y-%m-%d") and v)]
"""A calendar day in the location's timezone, "2026-11-30"."""

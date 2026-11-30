"""NOAA NDBC buoy observations: waves and water temperature."""

from dataclasses import dataclass
from datetime import UTC, datetime

from fishingrpt.providers.base import Provider, ProviderError

REALTIME = "https://www.ndbc.noaa.gov/data/realtime2/{station}.txt"


@dataclass(frozen=True)
class BuoyObservation:
    time: datetime
    wave_height_m: float | None
    dominant_period_s: float | None
    wave_from_deg: float | None
    water_temperature_c: float | None


def _value(raw: str) -> float | None:
    return None if raw == "MM" else float(raw)


def parse_realtime(text: str) -> list[BuoyObservation]:
    """Standard meteorological file, newest row first; "MM" marks a missing value."""
    lines = text.splitlines()
    if not lines or not lines[0].startswith("#"):
        return []
    columns = lines[0].lstrip("#").split()
    observations: list[BuoyObservation] = []
    for line in lines:
        if line.startswith("#") or not line.strip():
            continue
        row = dict(zip(columns, line.split(), strict=False))
        observations.append(
            BuoyObservation(
                time=datetime(
                    int(row["YY"]),
                    int(row["MM"]),
                    int(row["DD"]),
                    int(row["hh"]),
                    int(row["mm"]),
                    tzinfo=UTC,
                ),
                wave_height_m=_value(row.get("WVHT", "MM")),
                dominant_period_s=_value(row.get("DPD", "MM")),
                wave_from_deg=_value(row.get("MWD", "MM")),
                water_temperature_c=_value(row.get("WTMP", "MM")),
            )
        )
    return observations


class NdbcProvider(Provider):
    name = "NOAA NDBC"

    async def observations(self, station_id: str) -> list[BuoyObservation]:
        response = await self._get(REALTIME.format(station=station_id))
        observations = parse_realtime(response.text)
        if not observations:
            raise ProviderError(self.name, f"no observations for buoy {station_id}")
        return observations

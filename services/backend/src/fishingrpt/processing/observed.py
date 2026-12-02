"""Elapsed hours of today from station reports, and how they join the forecast.

The National Weather Service forecast grid starts at the hour it was last issued, so the hours
before that, earlier today, have no forecast. Stations report what actually happened. This module
turns a station's irregular reports into clock hours, chooses which stations are worth asking, and
merges the result with the forecast without mixing the two inside one hour:

- An hour that has fully elapsed uses the station's report when it has one, and the forecast
  otherwise. Its values are one source's, never a blend.
- The hour in progress and every later hour use the forecast.
- A value a report did not give stays null. Nothing is interpolated or borrowed, so a gap in the
  reports is a gap on the chart.
"""

import math
import re
from collections import defaultdict
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

from fishingrpt.models import HourlyWeather, HourObservation

HOUR = timedelta(hours=1)

# Airport weather stations (ASOS and AWOS): a four-letter identifier starting K (contiguous US),
# P (Alaska, Hawaii, Pacific) or T (Caribbean). They report sky and present weather as well as
# temperature and wind, and are the stations the NWS itself uses for observed conditions.
# Roadside, school and volunteer stations (CWOP) have no such guarantee and are not used.
_AIRPORT = re.compile(r"^[KPT][A-Z]{3}$")

# A station this far above the sea reads the weather of the hills, not the shore
MAX_ELEVATION_M = 100.0
# Farther than this, a station says little about a fishing spot
MAX_DISTANCE_KM = 50.0
# Within this distance a station is labeled a close match
CLOSE_KM = 25.0
# How many of the nearest eligible stations may be asked before giving up on a place
MAX_CANDIDATES = 3
# A station must have reported temperature and wind in at least this many of the last day's hours
MIN_REPORTED_HOURS = 8


@dataclass(frozen=True)
class Candidate:
    id: str
    name: str
    distance_km: float


def distance_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    p1, p2 = math.radians(lat1), math.radians(lat2)
    a = (
        math.sin((p2 - p1) / 2) ** 2
        + math.cos(p1) * math.cos(p2) * math.sin(math.radians(lon2 - lon1) / 2) ** 2
    )
    return 2 * 6371.0 * math.asin(math.sqrt(a))


def eligible_stations(stations: list[dict[str, Any]], lat: float, lon: float) -> list[Candidate]:
    """Airport stations near sea level and close to the place, nearest first.

    `stations` are the NWS station list for the place's forecast grid. Ordering is by distance to
    the place itself, not to the grid point the list was built around.
    """
    found: list[Candidate] = []
    for s in stations:
        elevation = s.get("elevationM")
        if not _AIRPORT.match(s["id"]):
            continue
        if elevation is not None and elevation > MAX_ELEVATION_M:
            continue
        km = distance_km(lat, lon, s["lat"], s["lon"])
        if km <= MAX_DISTANCE_KM:
            found.append(Candidate(id=s["id"], name=s["name"], distance_km=round(km, 1)))
    found.sort(key=lambda c: c.distance_km)
    return found[:MAX_CANDIDATES]


def _time(report: dict[str, Any]) -> datetime:
    return datetime.fromisoformat(report["time"]).astimezone(UTC)


def _floor_hour(t: datetime) -> datetime:
    return t.replace(minute=0, second=0, microsecond=0)


def reported_hours(reports: list[dict[str, Any]], now: datetime) -> int:
    """In how many of the last 24 hours the station gave both a temperature and a wind speed."""
    since = now - timedelta(hours=24)
    return len(
        {
            _floor_hour(_time(r))
            for r in reports
            if since <= _time(r) <= now
            and r.get("temperatureC") is not None
            and r.get("windSpeedMs") is not None
        }
    )


def is_adequate(reports: list[dict[str, Any]], now: datetime) -> bool:
    return reported_hours(reports, now) >= MIN_REPORTED_HOURS


def _richness(report: dict[str, Any]) -> int:
    keys = ("temperatureC", "windSpeedMs", "windFromDeg", "condition")
    return sum(report.get(k) is not None for k in keys)


def _first(reports: list[dict[str, Any]], key: str) -> dict[str, Any] | None:
    """The report that has `key`, nearest the middle of the hour (they arrive sorted that way)."""
    return next((r for r in reports if r.get(key) is not None), None)


def observed_hours(
    reports: list[dict[str, Any]], station_id: str, start: datetime, end: datetime
) -> dict[datetime, HourlyWeather]:
    """One observed hour per clock hour from `start` up to `end` in which the station reported.

    Stations report anywhere from every 5 minutes to once an hour, and sometimes skip. Within an
    hour the report with the most values is the hour's report, the one nearest the middle of the
    hour on a tie; its time is kept. A value that report lacks is taken from the nearest other
    report in the same hour that has it (wind speed and direction together), so a five-minute
    station's missing wind does not blank the hour. The hour's peak gust is the highest gust any
    report in it gave. Nothing is carried in from another hour, and hours with no usable report
    are absent, not filled.
    """
    buckets: dict[datetime, list[dict[str, Any]]] = defaultdict(list)
    for r in reports:
        t = _time(r)
        if start <= t < end:
            buckets[_floor_hour(t)].append(r)

    hours: dict[datetime, HourlyWeather] = {}
    for hour, rs in buckets.items():
        mid = hour + HOUR / 2
        rs.sort(key=lambda r: abs((_time(r) - mid).total_seconds()))
        best = max(rs, key=_richness)  # the first of equals: the one nearest the middle
        gusts = [r["windGustMs"] for r in rs if r.get("windGustMs") is not None]

        def value(key: str, best: dict[str, Any] = best, rs: list[dict[str, Any]] = rs) -> Any:
            if best.get(key) is not None:
                return best[key]
            other = _first(rs, key)
            return None if other is None else other[key]

        wind = best if best.get("windSpeedMs") is not None else _first(rs, "windSpeedMs")
        hours[hour] = HourlyWeather(
            time=hour,
            basis="observed",
            observation=HourObservation(station_id=station_id, reported_at=_time(best)),
            condition=value("condition"),
            temperature_c=value("temperatureC"),
            feels_like_c=None,
            precip_probability=None,
            cloud_cover=value("cloudCover"),
            humidity=value("humidity"),
            pressure_hpa=value("pressureHpa"),
            wind_speed_ms=wind["windSpeedMs"] if wind else None,
            # A gust is only meaningful beside a sustained wind from the same hour
            wind_gust_ms=max(gusts) if gusts and wind else None,
            wind_from_deg=wind.get("windFromDeg") if wind else best.get("windFromDeg"),
        )
    return hours


def merge_hourly(
    forecast: list[HourlyWeather],
    observed: dict[datetime, HourlyWeather],
    day_start: datetime,
    now: datetime,
) -> list[HourlyWeather]:
    """The forecast with today's elapsed hours replaced by observed hours where reports exist.

    `day_start` is local midnight today. Only hours from then up to the one in progress are
    eligible; earlier days and the future are the forecast's alone.
    """
    elapsed_end = _floor_hour(now)
    merged = {h.time: h for h in forecast}
    for t, hour in observed.items():
        if day_start <= t < elapsed_end:
            merged[t] = hour
    return sorted(merged.values(), key=lambda h: h.time)

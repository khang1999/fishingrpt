"""Sun and moon events and solunar periods, calculated with Astronomy Engine.

Mirrors apps/web/scripts/fixtures/astronomy.ts so live and demonstration data agree.
Major periods span two hours around the moon's upper and lower transits; minor periods
span one hour around moonrise and moonset.
"""

from collections.abc import Callable
from datetime import UTC, date, datetime, timedelta
from zoneinfo import ZoneInfo

import astronomy as ae

from fishingrpt.models import AstronomyData, DailyAstronomy, SolunarPeriod
from fishingrpt.models.astronomy import MoonPhaseName, SolunarEvent

MAJOR_HALF = timedelta(hours=1)
MINOR_HALF = timedelta(minutes=30)
PHASES: list[MoonPhaseName] = [
    "new-moon",
    "waxing-crescent",
    "first-quarter",
    "waxing-gibbous",
    "full-moon",
    "waning-gibbous",
    "last-quarter",
    "waning-crescent",
]


def _time(value: datetime) -> ae.Time:
    v = value.astimezone(UTC)
    return ae.Time.Make(v.year, v.month, v.day, v.hour, v.minute, v.second + v.microsecond / 1e6)


def _datetime(value: ae.Time | None) -> datetime | None:
    if value is None:
        return None
    utc: datetime = value.Utc()
    return utc.replace(tzinfo=UTC, microsecond=0)


def phase_name(angle: float) -> MoonPhaseName:
    return PHASES[round((angle % 360) / 45) % 8]


def _local_midnight(d: date, tz: ZoneInfo) -> datetime:
    return datetime(d.year, d.month, d.day, tzinfo=tz).astimezone(UTC)


def _all_events(
    start: datetime, end: datetime, search: Callable[[ae.Time], ae.Time | None]
) -> list[datetime]:
    """Every occurrence in [start, end)."""
    out: list[datetime] = []
    cursor = start
    while cursor < end:
        found = _datetime(search(_time(cursor)))
        if found is None or found >= end:
            break
        out.append(found)
        cursor = found + timedelta(hours=1)
    return out


def build_astronomy(lat: float, lon: float, timezone: str, start: date, days: int) -> AstronomyData:
    tz = ZoneInfo(timezone)
    observer = ae.Observer(lat, lon, 0)
    range_start = _local_midnight(start, tz)
    range_end = _local_midnight(start + timedelta(days=days), tz)
    moon, sun = ae.Body.Moon, ae.Body.Sun
    rise, set_ = ae.Direction.Rise, ae.Direction.Set

    events: dict[SolunarEvent, list[datetime]] = {
        "moonrise": _all_events(
            range_start, range_end, lambda t: ae.SearchRiseSet(moon, observer, rise, t, 2)
        ),
        "moonset": _all_events(
            range_start, range_end, lambda t: ae.SearchRiseSet(moon, observer, set_, t, 2)
        ),
        "moon-transit": _all_events(
            range_start, range_end, lambda t: ae.SearchHourAngle(moon, observer, 0, t).time
        ),
        "moon-opposite-transit": _all_events(
            range_start, range_end, lambda t: ae.SearchHourAngle(moon, observer, 12, t).time
        ),
    }

    def first_on(times: list[datetime], d: date) -> datetime | None:
        return next((t for t in times if t.astimezone(tz).date() == d), None)

    daily: list[DailyAstronomy] = []
    for i in range(days):
        d = start + timedelta(days=i)
        day_start, day_end = _local_midnight(d, tz), _local_midnight(d + timedelta(days=1), tz)

        def sun_event(found: ae.Time | None, day_end: datetime = day_end) -> datetime | None:
            t = _datetime(found)
            return t if t is not None and t < day_end else None

        begin = _time(day_start)
        noon = _time(day_start + (day_end - day_start) / 2)
        angle = ae.MoonPhase(noon)
        daily.append(
            DailyAstronomy(
                date=d.isoformat(),
                first_light=sun_event(ae.SearchAltitude(sun, observer, rise, begin, 1, -6)),
                sunrise=sun_event(ae.SearchRiseSet(sun, observer, rise, begin, 1)),
                sunset=sun_event(ae.SearchRiseSet(sun, observer, set_, begin, 1)),
                last_light=sun_event(ae.SearchAltitude(sun, observer, set_, begin, 1, -6)),
                moonrise=first_on(events["moonrise"], d),
                moonset=first_on(events["moonset"], d),
                moon_transit=first_on(events["moon-transit"], d),
                moon_opposite_transit=first_on(events["moon-opposite-transit"], d),
                moon_phase_angle=round(angle, 1),
                moon_phase=phase_name(angle),
                moon_illumination=round(ae.Illumination(moon, noon).phase_fraction, 3),
            )
        )

    solunar: list[SolunarPeriod] = []
    for event, times in events.items():
        major = event in ("moon-transit", "moon-opposite-transit")
        half = MAJOR_HALF if major else MINOR_HALF
        for t in times:
            solunar.append(
                SolunarPeriod(
                    type="major" if major else "minor",
                    start=t - half,
                    end=t + half,
                    event=event,
                    event_time=t,
                )
            )
    solunar.sort(key=lambda p: p.start)
    return AstronomyData(days=daily, solunar=solunar)

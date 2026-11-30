"""Parsing of provider payloads into the contract, using trimmed real responses."""

from datetime import UTC, datetime
from typing import Any

import pytest

from fishingrpt.models import TideEvent
from fishingrpt.providers.astronomy import build_astronomy, phase_name
from fishingrpt.providers.ndbc import parse_realtime
from fishingrpt.providers.noaa.coops import (
    curve_from_events,
    parse_currents,
    parse_curve,
    parse_events,
)
from fishingrpt.providers.nws import (
    condition_for,
    daily_from_hourly,
    expand_hourly,
    hourly_from_grid,
    remaining_day_from_hourly,
)


def utc(*args: int) -> datetime:
    return datetime(*args, tzinfo=UTC)


def test_hilo_events() -> None:
    payload = {
        "predictions": [
            {"t": "2026-11-30 04:36", "v": "0.579", "type": "H"},
            {"t": "2026-11-30 10:41", "v": "0.037", "type": "L"},
        ]
    }
    events = parse_events(payload)
    assert [e.type for e in events] == ["high", "low"]
    assert events[0].time == utc(2026, 11, 30, 4, 36)
    assert events[1].height_m == pytest.approx(0.037)


def test_interval_curve() -> None:
    payload = {
        "predictions": [
            {"t": "2026-11-30 00:00", "v": "0.5"},
            {"t": "2026-11-30 00:10", "v": "0.52"},
        ]
    }
    curve = parse_curve(payload)
    assert curve.start == utc(2026, 11, 30)
    assert curve.interval_minutes == 10
    assert curve.heights_m == [0.5, 0.52]


def test_curve_from_events_passes_through_highs_and_lows() -> None:
    events = [
        TideEvent(time=utc(2026, 11, 30, 0, 0), type="low", height_m=0.0),
        TideEvent(time=utc(2026, 11, 30, 6, 0), type="high", height_m=1.0),
        TideEvent(time=utc(2026, 11, 30, 12, 0), type="low", height_m=0.2),
    ]
    curve = curve_from_events(events, utc(2026, 11, 29, 20), utc(2026, 11, 30, 12))
    assert curve.start == utc(2026, 11, 30, 0, 0)
    assert len(curve.heights_m) == 73
    assert curve.heights_m[0] == 0.0
    assert curve.heights_m[36] == 1.0
    assert curve.heights_m[-1] == pytest.approx(0.2)
    assert curve.heights_m[18] == pytest.approx(0.5)
    rising = curve.heights_m[:37]
    assert rising == sorted(rising)


def test_current_events() -> None:
    payload = {
        "current_predictions": {
            "cp": [
                {
                    "Type": "slack",
                    "meanFloodDir": 180,
                    "meanEbbDir": 0,
                    "Time": "2026-11-30 02:05",
                    "Velocity_Major": 0,
                },
                {
                    "Type": "flood",
                    "meanFloodDir": 180,
                    "meanEbbDir": 0,
                    "Time": "2026-11-30 04:05",
                    "Velocity_Major": 24.6,
                },
                {
                    "Type": "ebb",
                    "meanFloodDir": 180,
                    "meanEbbDir": 0,
                    "Time": "2026-11-30 09:19",
                    "Velocity_Major": -84.2,
                },
            ]
        }
    }
    slack, flood, ebb = parse_currents(payload)
    assert (slack.type, slack.direction_to_deg) == ("slack", None)
    assert (flood.type, flood.speed_ms, flood.direction_to_deg) == ("max-flood", 0.25, 180)
    assert (ebb.type, ebb.speed_ms, ebb.direction_to_deg) == ("max-ebb", 0.84, 0)


NDBC = """#YY  MM DD hh mm WDIR WSPD GST  WVHT   DPD   APD MWD   PRES  ATMP  WTMP  DEWP  VIS PTDY  TIDE
#yr  mo dy hr mn degT m/s  m/s     m   sec   sec degT   hPa  degC  degC  degC  nmi  hPa    ft
2026 11 30 07 26  MM   MM   MM   0.7     4   3.8 163     MM    MM  14.3    MM   MM   MM    MM
2026 11 30 06 56  MM   MM   MM    MM    MM   3.9  MM     MM    MM    MM    MM   MM   MM    MM
"""


def test_buoy_observations() -> None:
    newest, older = parse_realtime(NDBC)
    assert newest.time == utc(2026, 11, 30, 7, 26)
    assert (newest.wave_height_m, newest.dominant_period_s, newest.wave_from_deg) == (0.7, 4, 163)
    assert newest.water_temperature_c == 14.3
    assert older.wave_height_m is None and older.water_temperature_c is None


GRID = {
    "temperature": {"values": [{"validTime": "2026-11-30T00:00:00+00:00/PT2H", "value": 13.3333}]},
    "apparentTemperature": {
        "values": [{"validTime": "2026-11-30T00:00:00+00:00/PT1H", "value": 11.1}]
    },
    "skyCover": {"values": [{"validTime": "2026-11-30T00:00:00+00:00/PT2H", "value": 75}]},
    "relativeHumidity": {"values": [{"validTime": "2026-11-30T00:00:00+00:00/PT2H", "value": 77}]},
    "windSpeed": {"values": [{"validTime": "2026-11-30T00:00:00+00:00/PT2H", "value": 18.0}]},
    "windGust": {"values": [{"validTime": "2026-11-30T01:00:00+00:00/PT1H", "value": 36.0}]},
    "windDirection": {"values": [{"validTime": "2026-11-30T00:00:00+00:00/PT2H", "value": 170}]},
    "probabilityOfPrecipitation": {
        "values": [{"validTime": "2026-11-30T00:00:00+00:00/PT2H", "value": 60}]
    },
    "weather": {
        "values": [
            {
                "validTime": "2026-11-30T00:00:00+00:00/PT2H",
                "value": [{"coverage": "likely", "weather": "rain_showers", "intensity": "light"}],
            }
        ]
    },
    "pressure": {"values": [{"validTime": "2026-11-30T00:00:00+00:00/PT6H", "value": 29.98}]},
}


def test_grid_durations_expand_to_hours() -> None:
    hours = expand_hourly(
        {"values": [{"validTime": "2026-11-30T00:00:00+00:00/P1DT2H", "value": 1}]}
    )
    assert len(hours) == 26


def test_hourly_weather_in_si_units() -> None:
    first, second = hourly_from_grid(GRID, utc(2026, 11, 30, 0), utc(2026, 11, 30, 3))
    assert first.time == utc(2026, 11, 30, 0)
    assert first.temperature_c == 13.3
    assert first.feels_like_c == 11.1
    assert second.feels_like_c is None
    assert first.wind_speed_ms == 5.0
    assert first.wind_gust_ms is None and second.wind_gust_ms == 10.0
    assert first.cloud_cover == 0.75 and first.humidity == 0.77 and first.precip_probability == 0.6
    assert first.pressure_hpa == pytest.approx(1015.2, abs=0.1)
    assert first.condition == "rain"


@pytest.mark.parametrize(
    ("sky", "pop", "entries", "expected"),
    [
        (0.05, 0, None, "clear"),
        (0.5, 0, None, "partly-cloudy"),
        (0.95, 0, None, "overcast"),
        (0.9, 0.2, [{"weather": "rain_showers", "coverage": "slight_chance"}], "overcast"),
        (0.9, 0.7, [{"weather": "rain", "coverage": "chance", "intensity": "heavy"}], "heavy-rain"),
        (0.9, 0.6, [{"weather": "drizzle", "coverage": "likely"}], "drizzle"),
        (0.9, 0.4, [{"weather": "thunderstorms", "coverage": "chance"}], "thunderstorm"),
        (0.3, 0, [{"weather": "fog", "coverage": "patchy"}], "fog"),
    ],
)
def test_conditions(
    sky: float, pop: float, entries: list[dict[str, str]] | None, expected: str
) -> None:
    assert condition_for(sky, pop, entries) == expected


def varying_grid() -> dict[str, Any]:
    """Two local days of hourly values: temperature rises by a degree an hour from 0 °C."""
    start = "2026-11-30T05:00:00+00:00"
    hourly = [
        {"validTime": f"2026-11-30T{h:02d}:00:00+00:00/PT1H", "value": h - 5} for h in range(5, 24)
    ]
    hourly += [
        {"validTime": f"2026-12-01T{h:02d}:00:00+00:00/PT1H", "value": h + 14} for h in range(0, 5)
    ]
    return {
        **GRID,
        "temperature": {"values": hourly},
        "windSpeed": {"values": [{"validTime": f"{start}/P1D", "value": 36}]},
        "windDirection": {"values": [{"validTime": f"{start}/P1D", "value": 90}]},
    }


DAY = datetime(2026, 11, 30).date()
NEXT_DAY = datetime(2026, 12, 1).date()


def test_full_day_summary_is_unchanged_and_says_it_is_full() -> None:
    grid = {
        **GRID,
        "temperature": {"values": [{"validTime": "2026-11-30T05:00:00+00:00/P2D", "value": 10}]},
        "windSpeed": {"values": [{"validTime": "2026-11-30T05:00:00+00:00/P2D", "value": 36}]},
        "windDirection": {"values": [{"validTime": "2026-11-30T05:00:00+00:00/P2D", "value": 90}]},
    }
    hours = hourly_from_grid(grid, utc(2026, 11, 30, 5), utc(2026, 12, 2, 5))
    days = daily_from_hourly(hours, "America/New_York", [DAY, NEXT_DAY], utc(2026, 11, 30, 12))
    assert [d.date for d in days] == ["2026-11-30", "2026-12-01"]
    assert all(d.coverage.kind == "full" and d.coverage.hours == 24 for d in days)
    assert days[0].wind_speed_max_ms == 10.0
    assert days[0].prevailing_wind_from_deg == 90
    assert days[0].coverage.starts_at == utc(2026, 11, 30, 5)
    assert days[0].coverage.ends_at == utc(2026, 12, 1, 5)


def test_today_gets_a_remaining_day_summary_after_the_forecast_starts_late() -> None:
    # NWS issued the forecast at 15:00 Eastern; today has 9 hours left and tomorrow is complete
    grid = {
        **GRID,
        "temperature": {
            "values": [
                {"validTime": "2026-11-30T20:00:00+00:00/PT1H", "value": 10},
                {"validTime": "2026-11-30T21:00:00+00:00/PT1H", "value": 14},
                {"validTime": "2026-11-30T22:00:00+00:00/PT1H", "value": 12},
                {"validTime": "2026-11-30T23:00:00+00:00/PT1H", "value": 8},
                {"validTime": "2026-12-01T00:00:00+00:00/PT1H", "value": 6},
                {"validTime": "2026-12-01T01:00:00+00:00/PT1H", "value": 5},
                {"validTime": "2026-12-01T02:00:00+00:00/PT1H", "value": 4},
                {"validTime": "2026-12-01T03:00:00+00:00/PT1H", "value": 3},
                {"validTime": "2026-12-01T04:00:00+00:00/PT1H", "value": 2},
                {"validTime": "2026-12-01T05:00:00+00:00/P1D", "value": 1},
            ]
        },
        "windSpeed": {"values": [{"validTime": "2026-11-30T20:00:00+00:00/P2D", "value": 36}]},
        "windDirection": {"values": [{"validTime": "2026-11-30T20:00:00+00:00/P2D", "value": 90}]},
    }
    hours = hourly_from_grid(grid, utc(2026, 11, 30, 5), utc(2026, 12, 2, 5))
    now = utc(2026, 11, 30, 20, 20)  # 3:20 PM Eastern, inside the 3 PM hour
    days = daily_from_hourly(hours, "America/New_York", [DAY, NEXT_DAY], now)

    today = days[0]
    assert today.date == "2026-11-30"
    assert today.coverage.kind == "remaining"
    assert today.coverage.hours == 9
    assert today.coverage.starts_at == utc(2026, 11, 30, 20)
    assert today.coverage.ends_at == utc(2026, 12, 1, 5)
    # Only the hours still ahead count: the 3 PM hour is in progress
    assert today.high_c == 14
    assert today.low_c == 2
    assert today.wind_speed_max_ms == 10.0
    assert all(d.coverage.kind == "full" for d in days[1:])


def test_remaining_summary_skips_hours_already_past() -> None:
    hours = hourly_from_grid(varying_grid(), utc(2026, 11, 30, 5), utc(2026, 12, 2, 5))
    day = remaining_day_from_hourly(hours, "America/New_York", DAY, utc(2026, 11, 30, 20, 20))
    assert day is not None
    assert day.coverage.starts_at == utc(2026, 11, 30, 20)
    assert day.coverage.hours == 9
    # Values from the 15:00 hour (20:00 UTC) on: 15 to 18 °C, then 14 to 18 °C after midnight UTC
    assert day.low_c == 14
    assert day.high_c == 18


def test_remaining_summary_needs_a_few_hours_left() -> None:
    hours = hourly_from_grid(varying_grid(), utc(2026, 11, 30, 5), utc(2026, 12, 2, 5))
    assert (
        remaining_day_from_hourly(hours, "America/New_York", DAY, utc(2026, 12, 1, 3, 30)) is None
    )


def test_remaining_summary_applies_only_to_today() -> None:
    hours = hourly_from_grid(varying_grid(), utc(2026, 11, 30, 5), utc(2026, 12, 1, 5))
    # Tomorrow has no hours forecast at all, so it stays absent rather than being partial
    days = daily_from_hourly(hours, "America/New_York", [DAY, NEXT_DAY], utc(2026, 11, 30, 20, 20))
    assert [d.date for d in days] == ["2026-11-30"]


def test_moon_phase_names() -> None:
    assert phase_name(0) == "new-moon"
    assert phase_name(359) == "new-moon"
    assert phase_name(180) == "full-moon"
    assert phase_name(260) == "last-quarter"


def test_astronomy_has_no_rating_and_spans_the_days() -> None:
    data = build_astronomy(36.83, -75.97, "America/New_York", datetime(2026, 11, 29).date(), 9)
    assert len(data.days) == 9
    assert {p.type for p in data.solunar} == {"major", "minor"}
    dumped = data.model_dump(by_alias=True)
    assert "rating" not in dumped["solunar"][0]

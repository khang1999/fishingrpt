"""Today's elapsed hours from station reports: reading the feed, choosing stations, joining the
forecast, the daily summaries, and the service behavior around failures and caching."""

import asyncio
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from typing import Any

import pytest

from fishingrpt.cache import LocalCache
from fishingrpt.locations import get_spot
from fishingrpt.models import HourlyWeather
from fishingrpt.models.common import DatasetAvailable
from fishingrpt.processing.observed import (
    MAX_CANDIDATES,
    eligible_stations,
    is_adequate,
    merge_hourly,
    observed_hours,
)
from fishingrpt.providers import ProviderError
from fishingrpt.providers.nws import (
    condition_from_observation,
    daily_from_hourly,
    hourly_from_grid,
    normalize_observations,
    summarize_day,
)
from fishingrpt.services.datasets import DatasetService


def utc(year: int, month: int, day: int, hour: int = 0, minute: int = 0) -> datetime:
    return datetime(year, month, day, hour, minute, tzinfo=UTC)


# ── Reading the feed ──────────────────────────────────────────────────


def feature(timestamp: str, **properties: Any) -> dict[str, Any]:
    return {"properties": {"timestamp": timestamp, **properties}}


def q(value: float | None, unit: str, qc: str = "V") -> dict[str, Any]:
    return {"value": value, "unitCode": unit, "qualityControl": qc}


KMH, DEGC, PA = "wmoUnit:km_h-1", "wmoUnit:degC", "wmoUnit:Pa"


def test_observations_are_normalized_to_si_units() -> None:
    reports = normalize_observations(
        {
            "features": [
                feature(
                    "2026-11-30T15:53:00+00:00",
                    temperature=q(10.0, DEGC),
                    windSpeed=q(18.0, KMH),
                    windGust=q(36.0, KMH),
                    windDirection=q(190, "wmoUnit:degree_(angle)"),
                    relativeHumidity=q(80, "wmoUnit:percent"),
                    barometricPressure=q(101500, PA),
                    cloudLayers=[{"amount": "OVC"}],
                )
            ]
        }
    )
    assert reports == [
        {
            "time": "2026-11-30T15:53:00+00:00",
            "temperatureC": 10.0,
            "windSpeedMs": 5.0,
            "windGustMs": 10.0,
            "windFromDeg": 190,
            "condition": "overcast",
            "cloudCover": 1.0,
            "humidity": 0.8,
            "pressureHpa": 1015.0,
        }
    ]


def test_a_missing_gust_stays_missing_and_a_bad_value_is_dropped() -> None:
    reports = normalize_observations(
        {
            "features": [
                feature(
                    "2026-11-30T15:53:00+00:00",
                    temperature=q(10.0, DEGC, qc="X"),  # failed quality control
                    windSpeed=q(18.0, KMH),
                    windGust=q(None, KMH),  # not reported: never derived
                ),
                feature(
                    "2026-11-30T16:53:00+00:00",
                    temperature=q(900.0, DEGC),  # a sensor fault, not weather
                    windSpeed=q(18.0, KMH),
                    windGust=q(10.0, KMH),  # below the sustained speed: not a gust
                ),
                feature("2026-11-30T17:53:00+00:00", windSpeed=q(5.0, "wmoUnit:unknown")),
                feature("not a time", windSpeed=q(5.0, KMH)),
            ]
        }
    )
    assert [(r["temperatureC"], r["windSpeedMs"], r["windGustMs"]) for r in reports] == [
        (None, 5.0, None),
        (None, 5.0, None),
    ]


def test_reports_come_back_oldest_first() -> None:
    reports = normalize_observations(
        {
            "features": [
                feature("2026-11-30T16:53:00+00:00", temperature=q(2, DEGC)),
                feature("2026-11-30T15:53:00+00:00", temperature=q(1, DEGC)),
            ]
        }
    )
    assert [r["temperatureC"] for r in reports] == [1, 2]


@pytest.mark.parametrize(
    ("weather", "layers", "expected"),
    [
        ([{"rawString": "TSRA"}], None, "thunderstorm"),
        ([{"rawString": "+RA"}], None, "heavy-rain"),
        ([{"rawString": "-SHRA"}], None, "rain"),
        ([{"rawString": "DZ"}], None, "drizzle"),
        ([{"rawString": "FG"}], None, "fog"),
        # Mist is not fog, and "in the vicinity" is not at the station
        ([{"rawString": "BR"}], [{"amount": "BKN"}], "mostly-cloudy"),
        ([{"rawString": "VCSH"}], [{"amount": "CLR"}], "clear"),
        (None, [{"amount": "FEW"}, {"amount": "BKN"}], "mostly-cloudy"),
        (None, [{"amount": "OVC"}], "overcast"),
        (None, None, None),
        ([], [], None),
    ],
)
def test_condition_from_a_report(
    weather: list[dict[str, str]] | None, layers: list[dict[str, str]] | None, expected: str | None
) -> None:
    assert condition_from_observation(weather, layers) == expected


# ── Choosing stations ─────────────────────────────────────────────────

PLACE = (36.83, -75.97)


def station(id: str, dlat: float = 0.0, elevation: float | None = 3.0) -> dict[str, Any]:
    return {
        "id": id,
        "name": f"{id} station",
        "lat": PLACE[0] + dlat,
        "lon": PLACE[1],
        "elevationM": elevation,
    }


def test_stations_must_be_airports_near_sea_level_and_close() -> None:
    stations = [
        station("C9585", 0.01),  # volunteer station
        station("KHIL", 0.02, elevation=240),  # on a hill
        station("KFAR", 1.0),  # about 110 km away
        station("KORF", 0.2),
        station("KNTU", 0.1),
        station("KNGU", 0.15, elevation=None),  # elevation unknown is allowed
        station("KOXB", 0.3),
    ]
    found = eligible_stations(stations, *PLACE)
    assert [c.id for c in found] == ["KNTU", "KNGU", "KORF"]
    assert len(found) <= MAX_CANDIDATES
    assert found[0].distance_km == pytest.approx(11.1, abs=0.2)


def test_an_inland_place_with_only_hill_and_volunteer_stations_has_none() -> None:
    assert eligible_stations([station("D0707", 0.01), station("KMTN", 0.05, 300)], *PLACE) == []


def hourly_reports(
    first: datetime, count: int, minute: int = 53, **values: Any
) -> list[dict[str, Any]]:
    base: dict[str, Any] = {
        "temperatureC": 8.0,
        "windSpeedMs": 4.0,
        "windGustMs": None,
        "windFromDeg": 200,
        "condition": "overcast",
        "cloudCover": 1.0,
        "humidity": 0.8,
        "pressureHpa": 1010.0,
    }
    return [
        {
            **base,
            **values,
            "time": (first + timedelta(hours=i)).replace(minute=minute).isoformat(),
        }
        for i in range(count)
    ]


def test_a_station_needs_enough_reported_hours() -> None:
    now = utc(2026, 11, 30, 20, 30)
    assert is_adequate(hourly_reports(utc(2026, 11, 30, 10), 8), now)
    assert not is_adequate(hourly_reports(utc(2026, 11, 30, 10), 7), now)
    # Reports without a wind speed do not count toward coverage
    assert not is_adequate(hourly_reports(utc(2026, 11, 30, 10), 12, windSpeedMs=None), now)


# ── Reports into clock hours ──────────────────────────────────────────

START, END = utc(2026, 11, 30, 5), utc(2026, 11, 30, 17)


def test_irregular_reports_become_one_hour_each() -> None:
    reports = hourly_reports(utc(2026, 11, 30, 5), 3, minute=53)  # 05, 06, 07
    # Hour 09: a station reporting every five minutes, one gust among them
    five = [
        {**reports_template(), "time": utc(2026, 11, 30, 9, m).isoformat()} for m in range(0, 60, 5)
    ]
    five[4]["windGustMs"] = 9.0
    hours = observed_hours(reports + five, "KORF", START, END)

    assert sorted(h.hour for h in hours) == [5, 6, 7, 9]  # 08 had no report: absent, not filled
    nine = hours[utc(2026, 11, 30, 9)]
    assert nine.wind_gust_ms == 9.0  # the hour's peak gust
    assert nine.time == utc(2026, 11, 30, 9)
    assert nine.basis == "observed"
    assert nine.observation is not None and nine.observation.station_id == "KORF"
    # A station never reports a chance of rain
    assert nine.precip_probability is None
    assert hours[utc(2026, 11, 30, 5)].wind_gust_ms is None


def reports_template() -> dict[str, Any]:
    return hourly_reports(utc(2026, 11, 30, 9), 1)[0]


def test_the_fuller_report_in_an_hour_wins_and_keeps_its_own_time() -> None:
    sparse = {**reports_template(), "time": utc(2026, 11, 30, 9, 30).isoformat(), "condition": None}
    full = {**reports_template(), "time": utc(2026, 11, 30, 9, 53).isoformat(), "temperatureC": 7.5}
    hour = observed_hours([sparse, full], "KORF", START, END)[utc(2026, 11, 30, 9)]
    assert hour.temperature_c == 7.5
    assert hour.condition == "overcast"
    assert hour.observation is not None
    assert hour.observation.reported_at == utc(2026, 11, 30, 9, 53)


def test_a_value_the_chosen_report_lacks_comes_from_another_in_the_same_hour() -> None:
    # The fuller report has no wind (as half of a five-minute station's reports do); its neighbour has
    full = {**reports_template(), "time": utc(2026, 11, 30, 9, 30).isoformat(), "windSpeedMs": None}
    full["windFromDeg"] = None
    windy = {
        **reports_template(),
        "time": utc(2026, 11, 30, 9, 40).isoformat(),
        "windSpeedMs": 6.0,
        "windFromDeg": 250,
        "temperatureC": None,
        "condition": None,
    }
    elsewhere = {
        **reports_template(),
        "time": utc(2026, 11, 30, 10, 5).isoformat(),
        "windSpeedMs": 9.0,
    }
    hour = observed_hours([full, windy, elsewhere], "KORF", START, END)[utc(2026, 11, 30, 9)]
    assert (hour.wind_speed_ms, hour.wind_from_deg) == (6.0, 250)  # speed and direction together
    assert hour.temperature_c == 8.0 and hour.condition == "overcast"
    assert hour.observation is not None
    assert hour.observation.reported_at == utc(2026, 11, 30, 9, 30)  # the fuller report's time


def test_a_gust_without_a_sustained_wind_is_not_shown() -> None:
    report = {**reports_template(), "windSpeedMs": None, "windFromDeg": None, "windGustMs": 9.0}
    hour = observed_hours([report], "KORF", START, END)[utc(2026, 11, 30, 9)]
    assert hour.wind_speed_ms is None and hour.wind_gust_ms is None


def test_a_calm_wind_has_no_direction() -> None:
    reports = normalize_observations(
        {
            "features": [
                feature(
                    "2026-11-30T15:53:00+00:00",
                    temperature=q(10, DEGC),
                    windSpeed=q(0, KMH),
                    windDirection=q(0, "wmoUnit:degree_(angle)"),
                )
            ]
        }
    )
    assert reports[0]["windSpeedMs"] == 0 and reports[0]["windFromDeg"] is None


def test_a_report_missing_a_value_leaves_it_null() -> None:
    report = {**reports_template(), "windGustMs": None, "condition": None, "windFromDeg": None}
    hour = observed_hours([report], "KORF", START, END)[utc(2026, 11, 30, 9)]
    assert hour.wind_gust_ms is None and hour.condition is None and hour.wind_from_deg is None
    assert hour.temperature_c == 8.0


def test_the_range_includes_its_start_and_excludes_its_end() -> None:
    reports = hourly_reports(utc(2026, 11, 30, 4), 14, minute=0)  # 04:00 through 17:00
    hours = observed_hours(reports, "KORF", START, END)
    assert min(hours) == START and max(hours) == utc(2026, 11, 30, 16)


def test_a_clock_change_day_keeps_every_hour() -> None:
    # 2026-11-01 in New York is 25 hours long: midnight EDT to midnight EST
    start, end = utc(2026, 11, 1, 4), utc(2026, 11, 2, 5)
    hours = observed_hours(hourly_reports(start, 25, minute=10), "KORF", start, end)
    assert len(hours) == 25


# ── Joining the forecast ──────────────────────────────────────────────


def forecast_hours(first: datetime, count: int) -> list[HourlyWeather]:
    return [
        HourlyWeather(
            time=first + timedelta(hours=i),
            condition="clear",
            temperature_c=10.0,
            feels_like_c=None,
            precip_probability=0.2,
            cloud_cover=None,
            humidity=None,
            pressure_hpa=None,
            wind_speed_ms=6.0,
            wind_gust_ms=8.0,
            wind_from_deg=90,
        )
        for i in range(count)
    ]


NOW = utc(2026, 11, 30, 15, 20)  # 10:20 in New York
DAY_START = utc(2026, 11, 30, 5)


def test_only_elapsed_hours_of_today_are_replaced() -> None:
    forecast = forecast_hours(utc(2026, 11, 29, 5), 72)
    observed = observed_hours(
        hourly_reports(utc(2026, 11, 29, 20), 30), "KORF", utc(2026, 11, 29), END
    )
    # Hours with reports before today and the current hour and later hold the forecast
    observed[utc(2026, 11, 30, 15)] = observed[utc(2026, 11, 30, 10)]
    merged = {h.time: h for h in merge_hourly(forecast, observed, DAY_START, NOW)}
    assert len(merged) == 72
    assert merged[utc(2026, 11, 29, 22)].basis == "forecast"
    assert merged[utc(2026, 11, 30, 5)].basis == "observed"
    assert merged[utc(2026, 11, 30, 14)].basis == "observed"
    assert merged[utc(2026, 11, 30, 15)].basis == "forecast"  # the hour in progress
    assert merged[utc(2026, 12, 1, 5)].basis == "forecast"


def test_an_elapsed_hour_without_a_report_keeps_its_forecast() -> None:
    forecast = forecast_hours(utc(2026, 11, 30, 5), 24)
    observed = observed_hours(hourly_reports(utc(2026, 11, 30, 5), 3), "KORF", START, END)
    del observed[utc(2026, 11, 30, 6)]
    merged = {h.time: h for h in merge_hourly(forecast, observed, DAY_START, NOW)}
    assert merged[utc(2026, 11, 30, 6)].basis == "forecast"
    assert merged[utc(2026, 11, 30, 6)].precip_probability == 0.2


def test_observed_hours_fill_where_the_forecast_has_not_started() -> None:
    forecast = forecast_hours(utc(2026, 11, 30, 12), 12)  # the grid was issued at 07:00 local
    observed = observed_hours(hourly_reports(utc(2026, 11, 30, 5), 10), "KORF", START, END)
    merged = merge_hourly(forecast, observed, DAY_START, NOW)
    assert merged[0].time == utc(2026, 11, 30, 5)
    assert [h.basis for h in merged].count("observed") == 10  # 05:00 through 14:00


# ── Daily summaries ───────────────────────────────────────────────────


def combined_day() -> list[HourlyWeather]:
    forecast = forecast_hours(utc(2026, 11, 30, 5), 24)
    reports = hourly_reports(utc(2026, 11, 30, 5), 10, windSpeedMs=4.0)
    reports[3]["windSpeedMs"] = 11.0
    reports[4]["temperatureC"] = None  # a missing reading, not a zero
    observed = observed_hours(reports, "KORF", START, END)
    return merge_hourly(forecast, observed, DAY_START, NOW)


def test_a_combined_day_keeps_observed_and_forecast_maximums_apart() -> None:
    day = summarize_day(combined_day(), date(2026, 11, 30), "full")
    assert day.basis == "combined"
    assert day.coverage.observed_hours == 10
    assert day.observed is not None and day.forecast is not None
    assert day.observed.hours == 10 and day.forecast.hours == 14
    assert day.observed.wind_speed_max_ms == 11.0
    assert day.forecast.wind_speed_max_ms == 6.0
    assert day.wind_speed_max_ms == 11.0
    # Observed gusts were never reported; only the forecast hours have any
    assert day.observed.wind_gust_max_ms is None
    assert day.forecast.wind_gust_max_ms == 8.0
    assert day.wind_gust_max_ms == 8.0


def test_missing_readings_do_not_distort_the_extremes() -> None:
    day = summarize_day(combined_day(), date(2026, 11, 30), "full")
    assert day.low_c == 8.0 and day.high_c == 10.0  # the null temperature counted as nothing
    # The chance of rain is a forecast figure; observed hours cannot lower or raise it
    assert day.precip_probability_max == 0.2


def test_an_all_forecast_day_has_only_a_forecast_slice() -> None:
    day = summarize_day(forecast_hours(utc(2026, 12, 1, 5), 24), date(2026, 12, 1), "full")
    assert day.basis == "forecast"
    assert day.observed is None and day.forecast is not None
    assert day.coverage.observed_hours == 0


def test_a_day_of_only_reports_has_no_chance_of_rain() -> None:
    reports = hourly_reports(utc(2026, 11, 30, 5), 24)
    observed = observed_hours(reports, "KORF", START, utc(2026, 12, 1, 5))
    day = summarize_day(list(observed.values()), date(2026, 11, 30), "full")
    assert day.basis == "observed"
    assert day.precip_probability_max is None
    assert day.forecast is None


def test_a_missing_direction_leaves_the_prevailing_wind_unknown() -> None:
    hours = [h.model_copy(update={"wind_from_deg": None}) for h in combined_day()]
    assert summarize_day(hours, date(2026, 11, 30), "full").prevailing_wind_from_deg is None


def test_today_is_summarized_once_the_morning_is_measured() -> None:
    # With the forecast starting at 07:00 local, earlier hours exist only because they were measured
    forecast = forecast_hours(utc(2026, 11, 30, 12), 36)
    observed = observed_hours(hourly_reports(utc(2026, 11, 30, 5), 10), "KORF", START, END)
    merged = merge_hourly(forecast, observed, DAY_START, NOW)
    days = daily_from_hourly(merged, "America/New_York", [date(2026, 11, 30)], NOW)
    assert len(days) == 1 and days[0].coverage.kind == "full"
    assert days[0].coverage.hours == 24 and days[0].coverage.observed_hours == 10


# ── The service ───────────────────────────────────────────────────────

SERVICE_NOW = utc(2026, 11, 30, 21, 20)  # 16:20 in Virginia Beach


def grid_properties() -> dict[str, Any]:
    span = "2026-11-30T14:00:00+00:00/P3D"
    return {
        "temperature": {"values": [{"validTime": span, "value": 10}]},
        "windSpeed": {"values": [{"validTime": span, "value": 18}]},
        "windDirection": {"values": [{"validTime": span, "value": 90}]},
        "probabilityOfPrecipitation": {"values": [{"validTime": span, "value": 20}]},
        "skyCover": {"values": [{"validTime": span, "value": 40}]},
    }


class FakeNws:
    name = "National Weather Service"

    def __init__(self) -> None:
        self.station_calls = 0
        self.observation_calls: list[str] = []
        self.station_list = [station("KORF", 0.05), station("KNTU", 0.1)]
        self.reports: dict[str, list[dict[str, Any]]] = {
            "KORF": hourly_reports(utc(2026, 11, 30, 3), 18),
            "KNTU": hourly_reports(utc(2026, 11, 30, 3), 18),
        }
        self.fail: set[str] = set()
        self.hang = False

    async def gridpoint(self, office: str, x: int, y: int) -> dict[str, Any]:
        return grid_properties()

    async def stations(self, office: str, x: int, y: int, limit: int = 20) -> list[dict[str, Any]]:
        self.station_calls += 1
        return self.station_list

    async def observations(
        self, station_id: str, start: datetime, end: datetime
    ) -> list[dict[str, Any]]:
        self.observation_calls.append(station_id)
        if self.hang:
            await asyncio.sleep(30)
        if station_id in self.fail:
            raise ProviderError(self.name, "HTTP 503")
        return self.reports[station_id]


class Clock:
    def __init__(self, now: datetime = SERVICE_NOW) -> None:
        self.now = now

    def __call__(self) -> datetime:
        return self.now


@pytest.fixture
def setup(tmp_path: Path) -> tuple[DatasetService, FakeNws, Clock]:
    nws, clock = FakeNws(), Clock()
    # Rudee Inlet's coordinates are the reference for FakeNws's stations
    service = DatasetService(LocalCache(str(tmp_path)), nws=nws, clock=clock)  # type: ignore[arg-type]
    return service, nws, clock


def spot() -> Any:
    found = get_spot("rudee-inlet")
    assert found
    return found


async def weather(service: DatasetService) -> DatasetAvailable[Any]:
    result = await service.weather(spot())
    assert isinstance(result, DatasetAvailable)
    return result


def near_rudee(nws: FakeNws, *ids: str) -> None:
    lat = spot().coordinates.lat
    lon = spot().coordinates.lon
    nws.station_list = [
        {
            "id": i,
            "name": f"{i} station",
            "lat": lat + 0.05 * (n + 1),
            "lon": lon,
            "elevationM": 3.0,
        }
        for n, i in enumerate(ids)
    ]


async def test_elapsed_hours_are_measured_and_the_rest_forecast(
    setup: tuple[DatasetService, FakeNws, Clock],
) -> None:
    service, nws, _ = setup
    near_rudee(nws, "KORF", "KNTU")
    result = await weather(service)
    today = [h for h in result.data.hourly if h.time.date() == date(2026, 11, 30)]
    observed = [h for h in today if h.basis == "observed"]
    assert [h.time.hour for h in observed] == list(range(5, 21))  # local 00:00 to 15:00
    assert all(h.observation and h.observation.station_id == "KORF" for h in observed)
    assert all(h.precip_probability is None for h in observed)
    assert all(h.basis == "forecast" for h in result.data.hourly if h.time >= utc(2026, 11, 30, 21))

    status = result.data.observations
    assert status.status == "available" and status.reason is None
    assert status.source is not None and status.source.station_id == "KORF"
    assert status.source.kind == "observed"
    assert status.latest_report_at == utc(2026, 11, 30, 20, 53)
    assert any(s.kind == "observed" and s.station_id == "KORF" for s in result.meta.sources)

    day = next(d for d in result.data.daily if str(d.date) == "2026-11-30")
    assert day.basis == "combined" and day.coverage.observed_hours == 16


async def test_observations_are_cached_by_station_not_by_request(
    setup: tuple[DatasetService, FakeNws, Clock],
) -> None:
    service, nws, clock = setup
    near_rudee(nws, "KORF")
    await weather(service)
    service.source_cache.clear_memo()
    clock.now += timedelta(minutes=5)  # inside the observation lifetime
    await weather(service)
    assert nws.station_calls == 1
    assert nws.observation_calls == ["KORF"]

    # A second place on another grid that picks the same station reuses its reports
    other = get_spot("lynnhaven-inlet")
    assert other
    nws.station_list = [
        {
            "id": "KORF",
            "name": "KORF station",
            "lat": other.coordinates.lat + 0.02,
            "lon": other.coordinates.lon,
            "elevationM": 3.0,
        }
    ]
    result = await service.weather(other)
    assert isinstance(result, DatasetAvailable)
    assert result.data.observations.source is not None
    assert result.data.observations.source.station_id == "KORF"
    assert nws.observation_calls == ["KORF"]


async def test_a_future_day_costs_nothing_extra(
    setup: tuple[DatasetService, FakeNws, Clock],
) -> None:
    """The observation fetch is the same one call per station whichever day is viewed."""
    service, nws, _ = setup
    near_rudee(nws, "KORF")
    for _ in range(5):  # five visitors, each opening a different day of the week
        await weather(service)
    assert nws.observation_calls == ["KORF"]


async def test_nothing_is_asked_before_an_hour_has_finished(
    setup: tuple[DatasetService, FakeNws, Clock],
) -> None:
    service, nws, clock = setup
    clock.now = utc(2026, 11, 30, 5, 30)  # 00:30 local
    near_rudee(nws, "KORF")
    result = await weather(service)
    assert nws.station_calls == 0 and nws.observation_calls == []
    assert result.data.observations.status == "unavailable"
    assert all(h.basis == "forecast" for h in result.data.hourly)


async def test_a_failed_station_keeps_the_forecast_whole(
    setup: tuple[DatasetService, FakeNws, Clock],
) -> None:
    service, nws, _ = setup
    near_rudee(nws, "KORF")
    nws.fail = {"KORF"}
    result = await weather(service)
    assert result.status == "available"
    assert result.data.observations.status == "unavailable"
    assert result.data.observations.reason == "Station reports could not be loaded."
    assert result.data.observations.source is None
    assert result.data.hourly and all(h.basis == "forecast" for h in result.data.hourly)
    assert not any(s.kind == "observed" for s in result.meta.sources)


async def test_a_station_that_never_answers_is_cut_off(
    setup: tuple[DatasetService, FakeNws, Clock], monkeypatch: pytest.MonkeyPatch
) -> None:
    service, nws, _ = setup
    near_rudee(nws, "KORF")
    nws.hang = True
    monkeypatch.setattr(service.settings, "observation_budget", 0.05)
    monkeypatch.setattr(service.source_cache, "refresh_budget", 5.0)
    started = asyncio.get_running_loop().time()
    result = await weather(service)
    assert asyncio.get_running_loop().time() - started < 2
    assert result.data.observations.reason == "Station reports took too long to load."
    assert all(h.basis == "forecast" for h in result.data.hourly)


async def test_the_next_station_is_tried_when_the_nearest_is_too_sparse(
    setup: tuple[DatasetService, FakeNws, Clock],
) -> None:
    service, nws, _ = setup
    near_rudee(nws, "KORF", "KNTU")
    nws.reports["KORF"] = hourly_reports(utc(2026, 11, 30, 18), 3)  # three hours: too few
    result = await weather(service)
    assert nws.observation_calls == ["KORF", "KNTU"]
    assert result.data.observations.source is not None
    assert result.data.observations.source.station_id == "KNTU"


async def test_the_station_with_the_most_measured_hours_wins(
    setup: tuple[DatasetService, FakeNws, Clock],
) -> None:
    service, nws, _ = setup
    near_rudee(nws, "KORF", "KNTU")
    # The nearest reports only every other hour; the next reports every hour
    nws.reports["KORF"] = hourly_reports(utc(2026, 11, 30, 3), 18)[::2]
    result = await weather(service)
    assert nws.observation_calls == ["KORF", "KNTU"]
    assert result.data.observations.source is not None
    assert result.data.observations.source.station_id == "KNTU"
    observed = [h for h in result.data.hourly if h.basis == "observed"]
    assert len(observed) == 16
    assert {h.observation.station_id for h in observed if h.observation} == {"KNTU"}


async def test_a_distant_station_does_not_replace_a_near_one_for_more_hours(
    setup: tuple[DatasetService, FakeNws, Clock],
) -> None:
    service, nws, _ = setup
    lat, lon = spot().coordinates.lat, spot().coordinates.lon
    nws.station_list = [
        {"id": "KORF", "name": "near", "lat": lat + 0.02, "lon": lon, "elevationM": 3.0},
        {"id": "KNTU", "name": "far", "lat": lat + 0.3, "lon": lon, "elevationM": 3.0},  # ~33 km
    ]
    nws.reports["KORF"] = hourly_reports(utc(2026, 11, 30, 3), 18)[::2]
    result = await weather(service)
    assert result.data.observations.source is not None
    assert result.data.observations.source.station_id == "KORF"
    assert result.data.observations.source.confidence == "high"
    assert nws.observation_calls == ["KORF"]  # the distant station was not even asked


async def test_a_nearer_station_keeps_the_place_on_a_tie(
    setup: tuple[DatasetService, FakeNws, Clock],
) -> None:
    service, nws, _ = setup
    near_rudee(nws, "KORF", "KNTU")
    # Both miss the same two hours: the next station is asked, finds no better, and the nearer stays
    for station_id in ("KORF", "KNTU"):
        nws.reports[station_id] = [
            r
            for r in hourly_reports(utc(2026, 11, 30, 3), 18)
            if r["time"][11:13] not in ("09", "10")
        ]
    result = await weather(service)
    assert nws.observation_calls == ["KORF", "KNTU"]
    assert result.data.observations.source is not None
    assert result.data.observations.source.station_id == "KORF"


async def test_no_adequate_station_is_reported_not_guessed(
    setup: tuple[DatasetService, FakeNws, Clock],
) -> None:
    service, nws, _ = setup
    near_rudee(nws, "KORF")
    nws.reports["KORF"] = []
    result = await weather(service)
    assert result.data.observations.reason == "Nearby stations have not reported enough today."
    assert all(h.basis == "forecast" for h in result.data.hourly)


async def test_only_inland_or_volunteer_stations_gives_no_observations(
    setup: tuple[DatasetService, FakeNws, Clock],
) -> None:
    service, nws, _ = setup
    lat = spot().coordinates.lat
    lon = spot().coordinates.lon
    nws.station_list = [
        {"id": "C9585", "name": "x", "lat": lat, "lon": lon, "elevationM": 5.0},
        {"id": "KHIL", "name": "y", "lat": lat, "lon": lon, "elevationM": 400.0},
    ]
    result = await weather(service)
    assert nws.observation_calls == []
    assert result.data.observations.status == "unavailable"
    assert "close enough" in (result.data.observations.reason or "")


async def test_old_reports_are_shown_as_stale_when_the_provider_fails_later(
    setup: tuple[DatasetService, FakeNws, Clock],
) -> None:
    service, nws, clock = setup
    near_rudee(nws, "KORF")
    await weather(service)
    service.source_cache.clear_memo()
    clock.now += timedelta(minutes=40)  # past the observation lifetime, within the same hour block
    nws.fail = {"KORF"}
    result = await weather(service)
    assert result.data.observations.status == "stale"
    assert any(h.basis == "observed" for h in result.data.hourly)  # the earlier reports still serve


async def test_delayed_reports_leave_the_latest_hours_forecast(
    setup: tuple[DatasetService, FakeNws, Clock],
) -> None:
    service, nws, _ = setup
    near_rudee(nws, "KORF")
    # The station stopped reporting at 17:53Z (12:53 local) though it is now 16:20 local
    nws.reports["KORF"] = hourly_reports(utc(2026, 11, 30, 3), 15)
    result = await weather(service)
    today = {h.time.hour: h for h in result.data.hourly if h.time.date() == date(2026, 11, 30)}
    assert today[17].basis == "observed"
    assert today[18].basis == "forecast" and today[20].basis == "forecast"
    assert result.data.observations.latest_report_at == utc(2026, 11, 30, 17, 53)


def test_forecast_hours_keep_their_own_values() -> None:
    hours = hourly_from_grid(grid_properties(), utc(2026, 11, 30, 14), utc(2026, 11, 30, 18))
    assert all(h.basis == "forecast" and h.observation is None for h in hours)

"""The matching rules, on invented stations: ranking, land, water bodies, buoys, overrides."""

from typing import Any

from fishingrpt.catalog.matching import PlaceFacts, Station, StationSet, match


class Land:
    """Stands in for the land index: a fixed crossing length per station id."""

    def __init__(self, crossings: dict[str, float] | None = None) -> None:
        self.crossings = crossings or {}

    def crossing_km(self, lat1: float, lon1: float, lat2: float, lon2: float) -> float:
        for sid, km in self.crossings.items():
            if abs(lat2 - float(sid)) < 1e-9:
                return km
        return 0.0


def km_north(km: float) -> float:
    return 36.0 + km / 111.195


def station(sid: str, km: float, name: str = "Somewhere", provider: str = "coops") -> Station:
    lat = km_north(km)
    return Station(provider, sid, name, lat, -76.0)


def place(name: str = "A spot", kind: str = "beach", exposure: str | None = None) -> PlaceFacts:
    return PlaceFacts("p", name, kind, 36.0, -76.0, exposure)


def sets(*stations: Station, key: str = "tides") -> dict[str, StationSet]:
    return {key: StationSet(list(stations))}


def tides(p: PlaceFacts, *stations: Station, land: Any = None, review: Any = None) -> Any:
    return match(p, "tides", sets(*stations), land or Land(), review)


def test_nearest_station_wins_among_equals() -> None:
    d = tides(place(), station("a", 3), station("b", 1))
    assert d.chosen and d.chosen.station.id == "b" and d.chosen.confidence == "high"


def test_a_medium_station_beats_a_low_one_that_is_nearer() -> None:
    """The regression that shipped: the first low candidate blocked every later medium one."""
    wrong_water = station(
        "near", 2, name="Chincoteague Bay Entrance"
    )  # high, minus land, minus water body
    ocean_side = station("far", 12)  # medium by distance alone
    land = Land({str(wrong_water.lat): 2.0})
    d = tides(place(exposure="ocean"), wrong_water, ocean_side, land=land)
    assert d.chosen and d.chosen.station.id == "far" and d.chosen.confidence == "medium"
    assert [c.station.id for c in d.rejected] == ["near"]


def test_land_between_demotes_one_level() -> None:
    s = station("x", 4)
    d = tides(place(), s, land=Land({str(s.lat): 3.0}))
    assert d.chosen and d.chosen.confidence == "medium"


def test_a_line_that_only_clips_the_coast_is_not_a_barrier() -> None:
    s = station("x", 10)  # 1.5 km of 10 is under the 30% rule
    d = tides(place(), s, land=Land({str(s.lat): 1.5}))
    assert d.chosen and d.chosen.confidence == "medium"  # distance alone: 10 km is medium


def test_beyond_the_limit_nothing_is_substituted() -> None:
    d = tides(place(), station("x", 45))
    assert d.chosen is None and d.unavailable_reason == "no station within range"


def test_a_low_confidence_match_is_withheld_with_the_reason() -> None:
    s = station("x", 20)  # low by distance
    d = tides(place(), s)
    assert d.chosen is None
    assert d.unavailable_reason and "rejected" in d.unavailable_reason


def test_ocean_place_and_sheltered_station_are_not_the_same_water() -> None:
    s = station("x", 4, name="Chincoteague Bay Entrance")
    d = tides(place(exposure="ocean"), s)
    assert d.chosen and d.chosen.confidence == "medium"
    assert "sheltered" in d.chosen.reason


def test_unknown_water_is_not_penalised() -> None:
    d = tides(place(), station("x", 4, name="Smith Point"))
    assert d.chosen and d.chosen.confidence == "high"


def test_a_gauge_at_the_spot_ignores_the_water_body_signal() -> None:
    d = tides(place(exposure="ocean"), station("x", 0.5, name="Back Bay Dock"))
    assert d.chosen and d.chosen.confidence == "high"


def test_buoys_are_medium_unless_the_place_faces_the_ocean() -> None:
    buoy = station("44099", 20, name="Cape Henry", provider="ndbc")
    src = {"waves:ndbc": StationSet([buoy])}
    bay = match(place(exposure=None), "waves", src, Land())
    ocean = match(place(exposure="ocean"), "waves", src, Land())
    assert bay.chosen and bay.chosen.confidence == "medium"
    assert ocean.chosen and ocean.chosen.confidence == "high"


def test_currents_are_much_more_local_than_tides() -> None:
    s = station("x", 8)
    assert tides(place(), s).chosen is not None
    assert match(place(), "currents", sets(s, key="currents"), Land()).chosen is None


def test_each_dataset_is_decided_on_its_own() -> None:
    near_tide, far_current = station("t", 1), station("c", 9)
    p = place()
    assert match(p, "tides", sets(near_tide), Land()).chosen is not None
    assert match(p, "currents", sets(far_current, key="currents"), Land()).chosen is None


def test_a_reviewed_override_names_the_station() -> None:
    d = tides(
        place(), station("near", 1), station("far", 9), review={"station": "far", "reason": "r"}
    )
    assert d.chosen and d.chosen.station.id == "far" and d.reviewed


def test_a_reviewed_override_can_withhold_a_station() -> None:
    d = tides(place(), station("near", 1), review={"unavailable": True, "reason": "wrong water"})
    assert d.chosen is None and d.reviewed and "wrong water" in (d.unavailable_reason or "")

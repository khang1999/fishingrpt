"""The generated catalog: hard-case station matches, and invariants over every place.

These need the committed snapshots and the `catalog` extra (shapely, pyshp, timezonefinder).
"""

import json
from pathlib import Path

import pytest

pytest.importorskip("shapely")

from fishingrpt.catalog import build as cat  # noqa: E402
from fishingrpt.catalog.golden import run_golden  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]


@pytest.fixture(scope="module")
def places() -> list[cat.Place]:
    return cat.build()


def test_hard_cases_match_their_pinned_expectations(places: list[cat.Place]) -> None:
    failures = [f"{name}: {detail}" for name, ok, detail in run_golden(places) if not ok]
    assert not failures, "\n".join(failures)


def test_every_place_has_a_timezone_and_a_state(places: list[cat.Place]) -> None:
    assert not [p.id for p in places if not p.timezone or not p.state][:10]


def test_ids_are_unique(places: list[cat.Place]) -> None:
    ids = [p.id for p in places]
    assert len(ids) == len(set(ids))


def test_no_low_confidence_match_is_ever_used(places: list[cat.Place]) -> None:
    for p in places:
        for d in p.decisions.values():
            assert d.chosen is None or d.chosen.confidence in ("high", "medium")


def test_indexable_places_are_curated_validated_and_high_confidence(
    places: list[cat.Place],
) -> None:
    for p in places:
        if p.indexable:
            tides = p.decisions["tides"].chosen
            assert p.curated and p.validated and tides and tides.confidence == "high", p.id


def test_unavailable_datasets_say_why(places: list[cat.Place]) -> None:
    for p in places[:3000]:
        for d in p.decisions.values():
            assert d.chosen is not None or d.unavailable_reason


def test_curated_ids_never_disappear() -> None:
    """Canonical URLs are forever: the lock lists every id ever published."""
    lock = set(json.loads((ROOT / "data" / "catalog" / "curated-ids.lock.json").read_text()))
    curated = json.loads((ROOT / "data" / "catalog" / "curated.json").read_text())
    current = {s["id"] for s in curated["spots"]} | {c["id"] for c in curated["cities"]}
    assert lock <= current, sorted(lock - current)

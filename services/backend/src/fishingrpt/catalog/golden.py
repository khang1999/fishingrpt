"""Hard-case expectations for station matching: data/catalog/matching-golden.json.

Each case is a place (inline, or a curated `placeId`) and what each dataset must and must not
resolve to. The cases are reviewed judgements about coastal geography (ocean side versus bay
side, barrier islands, sounds), pinned so a matcher change that breaks one fails the build.
"""

from __future__ import annotations

import json
from typing import Any, cast

from fishingrpt.catalog.build import Place, station_sets
from fishingrpt.catalog.classify import exposure
from fishingrpt.catalog.land import LandIndex
from fishingrpt.catalog.matching import RANK, Dataset, Decision, PlaceFacts, match
from fishingrpt.catalog.sources import DATA, SNAPSHOTS


def check(dataset: str, decision: Decision, expect: dict[str, Any]) -> list[str]:
    problems: list[str] = []
    chosen = decision.chosen
    if expect.get("unavailable"):
        if chosen:
            problems.append(f"{dataset}: expected unavailable, got {chosen.station.key}")
        return problems
    if "station" in expect:
        if not chosen:
            problems.append(f"{dataset}: expected {expect['station']}, got unavailable")
        elif expect["station"] not in (chosen.station.key, chosen.station.id):
            problems.append(f"{dataset}: expected {expect['station']}, got {chosen.station.key}")
    for bad in expect.get("not", []):
        if chosen and bad in (chosen.station.key, chosen.station.id):
            problems.append(f"{dataset}: must not use {bad}")
    if "minConfidence" in expect and (
        not chosen or RANK[chosen.confidence] < RANK[expect["minConfidence"]]
    ):
        problems.append(f"{dataset}: confidence below {expect['minConfidence']}")
    if (
        "maxConfidence" in expect
        and chosen
        and RANK[chosen.confidence] > RANK[expect["maxConfidence"]]
    ):
        problems.append(
            f"{dataset}: confidence {chosen.confidence} above {expect['maxConfidence']}"
        )
    return problems


def run_golden(places: list[Place] | None = None) -> list[tuple[str, bool, str]]:
    cases = json.loads((DATA / "matching-golden.json").read_text())["cases"]
    by_id = {p.id: p for p in places or []}
    sets = station_sets()
    land = LandIndex(SNAPSHOTS / "ne_10m_land.zip")
    results: list[tuple[str, bool, str]] = []
    for case in cases:
        problems: list[str] = []
        summary: list[str] = []
        for dataset, expect in case["expect"].items():
            if "placeId" in case and case["placeId"] in by_id:
                decision = by_id[case["placeId"]].decisions[dataset]
            else:
                pl = case["place"]
                facts = PlaceFacts(
                    case["name"],
                    case["name"],
                    pl["type"],
                    pl["lat"],
                    pl["lon"],
                    exposure(pl["type"], case["name"], pl.get("exposure")),
                )
                decision = match(facts, cast(Dataset, dataset), sets[dataset], land)
            problems += check(dataset, decision, expect)
            c = decision.chosen
            summary.append(
                f"{dataset}: {c.station.id + ' ' + c.confidence if c else 'unavailable'}"
            )
        detail = "; ".join(problems) if problems else "; ".join(summary)
        results.append((case["name"], not problems, detail))
    return results

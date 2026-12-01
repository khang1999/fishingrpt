"""python -m fishingrpt.catalog <command>

fetch                       refresh provider snapshots (network), then review and commit the diff
build [--check]             regenerate every output from committed inputs; --check fails on drift
candidates REGION [--limit] list promotion candidates for a region (see states.REGIONS)
promote PLACE_ID [...]      copy searchable places into curated.json for review
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from typing import Any

from fishingrpt.catalog import build as cat
from fishingrpt.catalog import report
from fishingrpt.catalog.golden import run_golden
from fishingrpt.catalog.sources import DATA
from fishingrpt.catalog.states import REGIONS, slug

REPORTS = DATA / "reports"


def cmd_fetch(_: argparse.Namespace) -> int:
    from fishingrpt.catalog.sources import fetch_all

    fetch_all()
    return 0


def cmd_build(args: argparse.Namespace) -> int:
    places = cat.build()
    files = cat.outputs(places)
    golden = run_golden(places)
    files[REPORTS / "coverage.md"] = report.coverage(places)
    files[REPORTS / "matching-validation.md"] = report.matching_validation(places, golden)
    stale = [str(p) for p, text in files.items() if not p.exists() or p.read_text() != text]
    if args.check:
        if stale:
            print(
                "Generated catalog files are out of date. Run: python -m fishingrpt.catalog build"
            )
            print("\n".join(f"  {s}" for s in stale))
            return 1
        print(f"catalog up to date ({len(places)} places)")
        return 0
    for path, text in files.items():
        report.write(path, text)
    failed = [g for g in golden if not g[1]]
    print(f"wrote {len(files)} files, {len(places)} places; {len(failed)} golden failures")
    return 1 if failed else 0


def cmd_candidates(args: argparse.Namespace) -> int:
    places = cat.build()
    text = report.candidates(places, args.region, args.limit)
    report.write(REPORTS / f"candidates-{args.region}.md", text)
    print(text)
    return 0


def promote_into(
    curated: dict[str, Any],
    places: dict[str, cat.Place],
    ids: list[str],
    city: str | None = None,
    city_name: str | None = None,
) -> None:
    """Append searchable places to the curated spots, creating the city or region if new."""
    cities = {c["id"]: c for c in curated["cities"]}
    for arg in ids:
        pid, _, chosen_name = arg.partition("=")
        p = places[pid]
        if p.curated:
            print(f"{pid}: already curated")
            continue
        name = chosen_name or re.sub(r"\s*\(.*\)$", "", p.name).strip()
        spot_slug = slug(re.sub(r"[^A-Za-z0-9 ]", "", name))
        label = city_name or p.city or name
        city_id = city or slug(re.sub(r"[^A-Za-z0-9 ]", "", label))
        if city_id not in cities:
            cities[city_id] = {
                "id": city_id,
                "name": label,
                "state": p.state,
                "lat": round(p.lat, 4),
                "lon": round(p.lon, 4),
                "zipCodes": [],
                "featured": False,
                "aliases": [],
            }
            curated["cities"].append(cities[city_id])
        if any(s["id"] == spot_slug for s in curated["spots"]):
            spot_slug = f"{spot_slug}-{p.state.lower()}"
        curated["spots"].append(
            {
                "id": spot_slug,
                "name": name,
                "type": p.type,
                "city": city_id,
                "lat": round(p.lat, 4),
                "lon": round(p.lon, 4),
                "zipCodes": [],
                "featured": False,
                "aliases": [],
                "source": pid,
            }
        )
        print(f"{pid} -> {spot_slug} ({city_id})")


def cmd_promote(args: argparse.Namespace) -> int:
    places = {p.id: p for p in cat.build()}
    path = DATA / "curated.json"
    curated = json.loads(path.read_text())
    promote_into(curated, places, args.ids, args.city, args.city_name)
    path.write_text(json.dumps(curated, indent=2, ensure_ascii=False) + "\n")
    print("Review data/catalog/curated.json, then run: python -m fishingrpt.catalog build")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(prog="python -m fishingrpt.catalog")
    sub = parser.add_subparsers(dest="cmd", required=True)
    sub.add_parser("fetch").set_defaults(fn=cmd_fetch)
    b = sub.add_parser("build")
    b.add_argument("--check", action="store_true")
    b.set_defaults(fn=cmd_build)
    c = sub.add_parser("candidates")
    c.add_argument("region", choices=sorted(REGIONS))
    c.add_argument("--limit", type=int, default=80)
    c.set_defaults(fn=cmd_candidates)
    pr = sub.add_parser("promote")
    pr.add_argument("ids", nargs="+", help="PLACE_ID or PLACE_ID=Display name")
    pr.add_argument("--city", help="existing or new city id to list the spots under")
    pr.add_argument("--city-name", help="display name when --city is new")
    pr.set_defaults(fn=cmd_promote)
    args = parser.parse_args()
    return int(args.fn(args))


if __name__ == "__main__":
    sys.exit(main())

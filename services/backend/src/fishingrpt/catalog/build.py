"""Build every generated location file from committed inputs. Deterministic and offline.

Inputs  (data/catalog): curated.json, overrides.json, snapshots/*
Outputs: backend places.json; frontend generated/curated.json, generated/stations.json and
         public/places-search.json; reports under data/catalog/reports and docs.

Tiers, from broad to narrow:
  searchable  every place in the index (a named coastal feature or tide station)
  validated   has a reliable tide match, a time zone and weather coverage: the report works
  curated     hand-listed in curated.json, with a static page; `indexable` only when it also
              passes the quality gate below, otherwise it keeps its page but stays out of the
              sitemap and gets noindex
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from fishingrpt.catalog.classify import exposure, place_type
from fishingrpt.catalog.geo import GridIndex
from fishingrpt.catalog.land import LandIndex
from fishingrpt.catalog.matching import Dataset, Decision, PlaceFacts, Station, StationSet, match
from fishingrpt.catalog.sources import DATA, SNAPSHOTS
from fishingrpt.catalog.states import COASTAL_STATES, slug

ROOT = DATA.parents[1]
BACKEND_PLACES = ROOT / "services/backend/src/fishingrpt/locations/places.json"
WEB_GENERATED = ROOT / "apps/web/lib/catalog/generated"
WEB_SEARCH = ROOT / "apps/web/public/places-search.json"
REPORTS = DATA / "reports"

DATASETS: list[Dataset] = ["tides", "currents", "water_temperature", "waves"]
# Types a visitor would plan a fishing trip around; others (a bare channel, a tide gauge in a
# creek) stay searchable and viewable but are never promoted to indexable pages
INDEXABLE_TYPES = {"inlet", "beach", "pier", "bay", "harbor", "bridge", "point"}
CITY_MAX_KM = 25.0


@dataclass
class Place:
    id: str
    name: str
    type: str
    lat: float
    lon: float
    state: str
    timezone: str = ""
    city: str | None = None  # display name of the nearest town
    city_id: str | None = None  # curated city slug
    source: str = "curated"  # curated | gnis | noaa
    curated: bool = False
    requested_indexable: bool = False
    featured: bool = False
    aliases: list[str] = field(default_factory=list)
    zip_codes: list[str] = field(default_factory=list)
    exposure: str | None = None
    decisions: dict[str, Decision] = field(default_factory=dict)
    retired: bool = False
    nws: list[object] | None = None

    @property
    def tides_ok(self) -> bool:
        d = self.decisions.get("tides")
        return bool(d and d.chosen)

    @property
    def validated(self) -> bool:
        return self.tides_ok and bool(self.timezone) and self.state in COASTAL_STATES

    @property
    def indexable(self) -> bool:
        d = self.decisions.get("tides")
        return bool(
            self.curated
            and self.requested_indexable
            and self.validated
            and d
            and d.chosen
            and d.chosen.confidence == "high"
            and self.type in INDEXABLE_TYPES
        )

    @property
    def tier(self) -> str:
        return "curated" if self.curated else "validated" if self.validated else "searchable"


def load(name: str) -> Any:
    return json.loads((SNAPSHOTS / name).read_text())


def _norm(name: str) -> str:
    return re.sub(r"[^a-z0-9 ]+", "", name.lower()).strip()


def station_sets() -> dict[str, dict[str, StationSet]]:
    tides = [Station("coops", str(r[0]), r[1], r[3], r[4]) for r in load("noaa-tides.json")]
    currents = [
        Station("coops", str(r[0]), r[1], r[2], r[3], int(r[4]) if r[4] is not None else None)
        for r in load("noaa-currents.json")
    ]
    water = [Station("coops", str(r[0]), r[1], r[3], r[4]) for r in load("noaa-watertemp.json")]
    buoys = [Station("ndbc", str(r[0]), r[1], r[2], r[3]) for r in load("ndbc-buoys.json")]
    return {
        "tides": {"tides": StationSet(tides)},
        "currents": {"currents": StationSet(currents)},
        "water_temperature": {
            "water_temperature:coops": StationSet(water),
            "water_temperature:ndbc": StationSet(buoys),
        },
        "waves": {"waves:ndbc": StationSet(buoys)},
    }


def collect_places(curated: dict[str, Any]) -> list[Place]:
    cities = {c["id"]: c for c in curated["cities"]}
    places: list[Place] = []
    for s in curated["spots"]:
        c = cities[s["city"]]
        places.append(
            Place(
                id=s["id"],
                name=s["name"],
                type=s["type"],
                lat=s["lat"],
                lon=s["lon"],
                state=c["state"],
                city=c["name"],
                city_id=c["id"],
                curated=True,
                requested_indexable=s.get("indexable", True),
                featured=s.get("featured", False),
                aliases=s.get("aliases", []),
                zip_codes=s.get("zipCodes", []),
                exposure=s.get("exposure"),
            )
        )
    existing = GridIndex(places, lambda p: (p.lat, p.lon))
    curated_names = {(p.state, _norm(p.name)) for p in places}
    for fid, name, cls, state, lat, lon in load("gnis-coastal.json"):
        if (state, _norm(name)) in curated_names:
            continue
        if any(
            p.curated and _norm(p.name) in _norm(name) for _, p in existing.within(lat, lon, 1.0)
        ):
            continue
        places.append(
            Place(f"gnis-{fid}", name, place_type(name, cls), lat, lon, state, source="gnis")
        )
    known = GridIndex(places, lambda p: (p.lat, p.lon))
    for sid, name, state, lat, lon, _kind in load("noaa-tides.json"):
        n = _norm(name)
        if any(n in _norm(p.name) or _norm(p.name) in n for _, p in known.within(lat, lon, 1.0)):
            continue  # the same place, already listed under its GNIS or curated name
        places.append(
            Place(
                f"noaa-{str(sid).lower()}",
                name,
                place_type(name, None),
                lat,
                lon,
                state,
                source="noaa",
            )
        )
    return places


def _timezone(tf: Any, lat: float, lon: float) -> str:
    """IANA zone for a point; a coastal point can fall just offshore, so widen in steps."""
    for step in (0, 0.02, 0.05, 0.1, 0.2):
        for dlat, dlon in ((0, 0), (step, 0), (-step, 0), (0, step), (0, -step)):
            zone = tf.timezone_at(lng=lon + dlon, lat=lat + dlat)
            if zone:
                return str(zone)
    return ""


def enrich(places: list[Place]) -> None:
    from timezonefinder import TimezoneFinder

    tf = TimezoneFinder()
    towns = GridIndex(load("census-places.json"), lambda t: (t[2], t[3]))
    zctas = GridIndex(load("census-zcta.json"), lambda z: (z[1], z[2]))
    for p in places:
        p.timezone = _timezone(tf, p.lat, p.lon)
        if p.city is None:
            near = [(d, t) for d, t in towns.within(p.lat, p.lon, CITY_MAX_KM) if t[1] == p.state]
            if near:
                p.city = near[0][1][0]
        if p.curated and not p.zip_codes:
            z = zctas.within(p.lat, p.lon, 8.0)
            p.zip_codes = [z[0][1][0]] if z else []
        p.exposure = exposure(p.type, p.name, p.exposure)


def match_places(places: list[Place], overrides: dict[str, Any]) -> None:
    sets = station_sets()
    land = LandIndex(SNAPSHOTS / "ne_10m_land.zip")
    for p in places:
        facts = PlaceFacts(p.id, p.name, p.type, p.lat, p.lon, p.exposure)
        for dataset in DATASETS:
            review = overrides.get(p.id, {}).get(dataset)
            p.decisions[dataset] = match(facts, dataset, sets[dataset], land, review)


def build(check_ids: bool = True) -> list[Place]:
    curated = json.loads((DATA / "curated.json").read_text())
    overrides = (
        json.loads((DATA / "overrides.json").read_text())
        if (DATA / "overrides.json").exists()
        else {}
    )
    overrides.pop("_comment", None)
    places = collect_places(curated)
    enrich(places)
    match_places(places, overrides)
    grids = SNAPSHOTS / "nws-grids.json"
    if grids.exists():
        known = json.loads(grids.read_text())
        for p in places:
            p.nws = known.get(p.id)
    check_curated(curated, places)
    ids = [p.id for p in places]
    assert len(ids) == len(set(ids)), "duplicate place ids"
    return places


def check_curated(curated: dict[str, Any], places: list[Place]) -> None:
    """Curated ids are URLs. They can never disappear, and each needs a resolvable time zone."""
    lock = CURATED_LOCK
    current = {s["id"] for s in curated["spots"]} | {c["id"] for c in curated["cities"]}
    if lock.exists():
        missing = set(json.loads(lock.read_text())) - current
        if missing:
            raise SystemExit(f"curated ids removed (they are live URLs): {sorted(missing)}")
    bad = [p.id for p in places if p.curated and not p.timezone]
    if bad:
        raise SystemExit(f"no time zone for curated places: {bad}")


# ---- outputs ---------------------------------------------------------------------------


def _match(p: Place, dataset: str) -> list[object] | None:
    d = p.decisions.get(dataset)
    if not d or not d.chosen:
        return None
    c = d.chosen
    return [c.station.key, c.distance_km, c.confidence]


def backend_payload(places: list[Place]) -> dict[str, Any]:
    used: dict[str, Station] = {}
    for p in places:
        for d in p.decisions.values():
            if d.chosen:
                used[d.chosen.station.key] = d.chosen.station
    records = []
    for p in sorted(places, key=lambda p: p.id):
        rec: dict[str, Any] = {
            "id": p.id,
            "name": p.name,
            "type": p.type,
            "lat": p.lat,
            "lon": p.lon,
            "tz": p.timezone,
            "state": p.state,
            "city": p.city,
            "tier": p.tier,
            "indexable": p.indexable,
        }
        matches = {ds: m for ds in DATASETS if (m := _match(p, ds))}
        if matches:
            rec["matches"] = matches
        if p.nws:
            rec["nws"] = p.nws
        records.append(rec)
    return {
        "version": 2,
        "stations": {
            k: [s.name, s.lat, s.lon] + ([s.bin] if s.bin is not None else [])
            for k, s in sorted(used.items())
        },
        "places": records,
    }


def web_curated(curated: dict[str, Any], places: list[Place]) -> dict[str, Any]:
    by_id = {p.id: p for p in places}
    states = sorted({c["state"] for c in curated["cities"]})
    return {
        "states": {
            code: {"name": COASTAL_STATES[code], "slug": slug(COASTAL_STATES[code])}
            for code in states
        },
        "cities": curated["cities"],
        "spots": [
            {
                **{k: v for k, v in s.items() if k not in ("indexable", "exposure")},
                "zipCodes": by_id[s["id"]].zip_codes,
                "timezone": by_id[s["id"]].timezone,
                "indexable": by_id[s["id"]].indexable,
            }
            for s in curated["spots"]
        ],
    }


def web_stations(places: list[Place]) -> dict[str, Any]:
    """What the Data sources page lists: each curated place's stations, or why there is none."""
    out: dict[str, Any] = {}
    key = {"water_temperature": "waterTemperature"}
    for p in places:
        if not p.curated:
            continue
        row: dict[str, Any] = {}
        for ds in DATASETS:
            d = p.decisions[ds]
            if d.chosen:
                c = d.chosen
                row[key.get(ds, ds)] = {
                    "id": c.station.id,
                    "name": c.station.name,
                    "distanceKm": c.distance_km,
                    "provider": c.station.provider,
                    "confidence": c.confidence,
                }
            else:
                row[key.get(ds, ds)] = {"unavailable": d.unavailable_reason or "no station"}
        out[p.id] = row
    return out


def search_payload(places: list[Place]) -> dict[str, Any]:
    tzs = sorted({p.timezone for p in places})
    rows = []
    for p in sorted(places, key=lambda p: p.id):
        if p.curated or p.retired:
            continue  # curated places come from the bundled catalog and have their own pages
        rows.append(
            [
                p.id,
                p.name,
                p.type,
                p.state,
                round(p.lat, 4),
                round(p.lon, 4),
                tzs.index(p.timezone),
                int(p.validated),
                p.city or "",
            ]
        )
    return {"v": 1, "states": COASTAL_STATES, "tz": tzs, "places": rows}


def _dump(obj: Any, *, indent: int | None = None) -> str:
    return (
        json.dumps(
            obj, indent=indent, separators=None if indent else (",", ":"), ensure_ascii=False
        )
        + "\n"
    )


CURATED_LOCK = DATA / "curated-ids.lock.json"


def outputs(places: list[Place]) -> dict[Path, str]:
    curated = json.loads((DATA / "curated.json").read_text())
    ids = {s["id"] for s in curated["spots"]} | {c["id"] for c in curated["cities"]}
    return {
        CURATED_LOCK: _dump(sorted(ids), indent=2),
        BACKEND_PLACES: _dump(backend_payload(places)),
        WEB_GENERATED / "curated.json": _dump(web_curated(curated, places), indent=2),
        WEB_GENERATED / "stations.json": _dump(web_stations(places), indent=2),
        WEB_SEARCH: _dump(search_payload(places)),
    }

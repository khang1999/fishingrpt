"""Download provider data and write compact, committed snapshots under data/catalog/snapshots.

Snapshots make the build offline and reproducible: `build` only reads them. Refresh with
`python -m fishingrpt.catalog fetch`, review the diff, commit. Sources and licences:

- NOAA CO-OPS station metadata, NDBC active stations, NWS API: US government, public domain.
- USGS GNIS Domestic Names: US government, public domain.
- US Census Gazetteer (places, ZCTAs): US government, public domain.
- Natural Earth 1:10m land: public domain.
OpenStreetMap is deliberately not used (ODbL share-alike terms).
"""

from __future__ import annotations

import csv
import io
import json
import re
import shutil
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path
from typing import Any

import httpx

from fishingrpt.catalog.geo import GridIndex
from fishingrpt.catalog.states import COASTAL_STATES, NAME_TO_CODE

ROOT = Path(__file__).resolve().parents[5]
DATA = ROOT / "data" / "catalog"
SNAPSHOTS = DATA / "snapshots"
CACHE = DATA / ".cache"

MDAPI = "https://api.tidesandcurrents.noaa.gov/mdapi/prod/webapi/stations.json"
NDBC_ACTIVE = "https://www.ndbc.noaa.gov/activestations.xml"
GNIS = (
    "https://prd-tnm.s3.amazonaws.com/StagedProducts/GeographicNames/DomesticNames/"
    "DomesticNames_National_Text.zip"
)
CENSUS = "https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2023_Gazetteer/"
LAND = "https://naciscdn.org/naturalearth/10m/physical/ne_10m_land.zip"
HEADERS = {"User-Agent": "FishingReport/0.1 (contact@fishingrpt.com)"}

# Imported features must be near a CO-OPS tide station: that is where tidal water is
GNIS_MAX_KM_FROM_TIDE_STATION = 5.0
GNIS_CLASSES = {"Bay", "Beach", "Channel", "Gut", "Bar", "Cape"}
# Bars and capes are numerous and mostly generic; keep those whose names say fishing water
GNIS_NAMED_ONLY = {"Bar", "Cape"}
FISHING_WORDS = re.compile(
    r"\b(inlet|pass|harbor|harbour|pier|jetty|jetties|bridge|cut|light|lighthouse|shoal)\b", re.I
)


def clean_name(name: str) -> str:
    """Make provider station names readable without changing what they describe."""
    name = name.strip()
    if name.isupper():  # some CO-OPS names are all capitals
        name = name.title()
    name = re.sub(r"\s*\(\d+\)$", "", name)  # NDBC appends a CDIP buoy number
    # Current stations are offsets from a landmark: "Cape Henry Light, 2.2 miles southeast of"
    offset = re.match(r"^(.+?),\s*(.+\bof|between)$", name)
    if offset:
        where = offset.group(2)
        name = f"{where[0].upper()}{where[1:]} {offset.group(1)}"
    return name


def _write(name: str, rows: Any) -> None:
    SNAPSHOTS.mkdir(parents=True, exist_ok=True)
    (SNAPSHOTS / name).write_text(
        json.dumps(rows, separators=(",", ":"), ensure_ascii=False) + "\n"
    )
    print(f"  {name}: {len(rows)} rows")


def _download(client: httpx.Client, url: str, dest: Path) -> Path:
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists():
        return dest
    print(f"  downloading {url}")
    with client.stream("GET", url) as r:
        r.raise_for_status()
        with dest.open("wb") as f:
            for chunk in r.iter_bytes():
                f.write(chunk)
    return dest


def fetch_noaa(client: httpx.Client, towns: GridIndex[list[object]]) -> list[list[object]]:
    def stations(kind: str) -> list[dict[str, Any]]:
        r = client.get(MDAPI, params={"type": kind}).raise_for_status()
        return r.json()["stations"]  # type: ignore[no-any-return]

    tides: list[list[object]] = []
    dropped = 0
    for s in stations("tidepredictions"):
        state = s["state"]
        if not state:
            # Some US stations (TWC..., TEC...) carry no state. Borrow the state of the nearest
            # town within 30 km; a station with no US town nearby is not ours (Canada, Mexico...)
            near = towns.within(s["lat"], s["lng"], 30.0)
            state = str(near[0][1][1]) if near else ""
        if state not in COASTAL_STATES:
            dropped += 1
            continue
        tides.append(
            [
                s["id"],
                clean_name(s["name"]),
                state,
                round(s["lat"], 5),
                round(s["lng"], 5),
                s["type"],
            ]
        )
    print(f"  ({dropped} tide stations outside the covered states or US)")
    _write("noaa-tides.json", tides)

    # Weak-and-variable currents ("W") have no meaningful predictions
    currents = [
        [
            s["id"],
            clean_name(s["name"]),
            round(s["lat"], 5),
            round(s["lng"], 5),
            s.get("currbin"),
            s["type"],
        ]
        for s in stations("currentpredictions")
        if s["type"] in ("H", "S")
    ]
    _write("noaa-currents.json", currents)

    water = [
        [s["id"], clean_name(s["name"]), s.get("state", ""), round(s["lat"], 5), round(s["lng"], 5)]
        for s in stations("watertemp")
        if not s.get("greatlakes")
    ]
    _write("noaa-watertemp.json", water)
    return tides


def fetch_ndbc(client: httpx.Client) -> None:
    root = ET.fromstring(client.get(NDBC_ACTIVE).raise_for_status().text)
    buoys = [
        [
            s.get("id", "").upper(),
            s.get("name", "").strip(),
            float(s.get("lat") or 0),
            float(s.get("lon") or 0),
        ]
        for s in root.iter("station")
        if s.get("met") == "y" and s.get("type") == "buoy" and not s.get("id", "").startswith("45")
    ]
    _write("ndbc-buoys.json", buoys)


def fetch_gnis(client: httpx.Client, tides: list[list[object]]) -> None:
    zpath = _download(client, GNIS, CACHE / "gnis.zip")
    near = GridIndex(tides, lambda t: (float(t[3]), float(t[4])))  # type: ignore[arg-type]
    rows: list[list[object]] = []
    seen: set[tuple[str, str]] = set()
    with zipfile.ZipFile(zpath) as z:
        member = next(n for n in z.namelist() if n.endswith("DomesticNames_National.txt"))
        reader = csv.DictReader(
            io.TextIOWrapper(z.open(member), encoding="utf-8-sig"), delimiter="|"
        )
        for r in reader:
            state = NAME_TO_CODE.get(r["state_name"])
            cls = r["feature_class"]
            name = r["feature_name"].strip()
            if not state or cls not in GNIS_CLASSES or "(historical)" in name:
                continue
            if cls in GNIS_NAMED_ONLY and not FISHING_WORDS.search(name):
                continue
            lat, lon = float(r["prim_lat_dec"]), float(r["prim_long_dec"])
            if not near.within(lat, lon, GNIS_MAX_KM_FROM_TIDE_STATION):
                continue
            # Same name twice in one state within the same ~2 km is one feature split by GNIS
            key = (f"{state}:{name.lower()}", f"{round(lat / 0.02)}:{round(lon / 0.02)}")
            if key in seen:
                continue
            seen.add(key)
            rows.append([int(r["feature_id"]), name, cls, state, round(lat, 5), round(lon, 5)])
    rows.sort(key=lambda r: int(r[0]))  # type: ignore[call-overload]
    _write("gnis-coastal.json", rows)


def fetch_towns(client: httpx.Client) -> list[list[object]]:
    pz = _download(client, CENSUS + "2023_Gaz_place_national.zip", CACHE / "census-places.zip")
    places: list[list[object]] = []
    with zipfile.ZipFile(pz) as z:
        text = io.TextIOWrapper(z.open(z.namelist()[0]), encoding="utf-8")
        for r in csv.DictReader(text, delimiter="\t"):
            r = {k.strip(): v.strip() for k, v in r.items()}
            if r["USPS"] in COASTAL_STATES and r["FUNCSTAT"] in (
                "A",
                "S",
            ):  # incorporated places and census-designated ones
                name = re.sub(r" (city|town|village|borough|municipality|CDP)$", "", r["NAME"])
                lat, lon = float(r["INTPTLAT"]), float(r["INTPTLONG"])
                places.append([name, r["USPS"], round(lat, 4), round(lon, 4)])
    _write("census-places.json", places)
    return places


def fetch_zcta(client: httpx.Client, tides: list[list[object]]) -> None:
    zz = _download(client, CENSUS + "2023_Gaz_zcta_national.zip", CACHE / "census-zcta.zip")
    near = GridIndex(tides, lambda t: (float(t[3]), float(t[4])))  # type: ignore[arg-type]
    zctas: list[list[object]] = []
    with zipfile.ZipFile(zz) as z:
        text = io.TextIOWrapper(z.open(z.namelist()[0]), encoding="utf-8")
        for r in csv.DictReader(text, delimiter="\t"):
            r = {k.strip(): v.strip() for k, v in r.items()}
            lat, lon = float(r["INTPTLAT"]), float(r["INTPTLONG"])
            if near.within(lat, lon, 30.0):
                zctas.append([r["GEOID"], round(lat, 4), round(lon, 4)])
    _write("census-zcta.json", zctas)


def fetch_land(client: httpx.Client) -> None:
    src = _download(client, LAND, CACHE / "ne_10m_land.zip")
    SNAPSHOTS.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(src, SNAPSHOTS / "ne_10m_land.zip")
    print("  ne_10m_land.zip copied")


def fetch_nws_grids(client: httpx.Client) -> None:
    """NWS forecast grid point for each curated place, so their reports need no extra lookup.
    Every other place resolves its grid on first request (and caches it for good)."""
    curated = json.loads((DATA / "curated.json").read_text())
    out: dict[str, list[object]] = {}
    for s in curated["spots"]:
        r = client.get(f"https://api.weather.gov/points/{s['lat']:.4f},{s['lon']:.4f}")
        if r.status_code != 200:
            print(f"  NWS points failed for {s['id']}: {r.status_code}")
            continue
        p = r.json()["properties"]
        out[s["id"]] = [p["gridId"], p["gridX"], p["gridY"]]
    _write("nws-grids.json", out)


def fetch_all() -> None:
    with httpx.Client(headers=HEADERS, timeout=120, follow_redirects=True) as client:
        print("Census places")
        towns = fetch_towns(client)
        print("NOAA CO-OPS")
        tides = fetch_noaa(client, GridIndex(towns, lambda t: (float(t[2]), float(t[3]))))  # type: ignore[arg-type]
        print("NDBC")
        fetch_ndbc(client)
        print("GNIS")
        fetch_gnis(client, tides)
        print("Census ZIP codes")
        fetch_zcta(client, tides)
        print("Natural Earth")
        fetch_land(client)
        print("NWS grid points (curated places)")
        fetch_nws_grids(client)

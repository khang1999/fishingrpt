#!/usr/bin/env python3
"""Resolve provider stations for every catalog spot and write locations/stations.json.

For each spot this picks the nearest NOAA CO-OPS tide prediction and current
prediction stations, the nearest NDBC buoy with meteorological data, the nearer of
the closest CO-OPS water temperature station and that buoy, and the NWS forecast
grid point. A station farther than its limit is left out, and
the report then says the measurement is not reported for that location.

Run after adding spots: .venv/bin/python scripts/resolve_stations.py
"""

from __future__ import annotations

import json
import math
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

import httpx

LOCATIONS = Path(__file__).resolve().parents[1] / "src" / "fishingrpt" / "locations"
# The Data sources page lists the same stations the API uses
FRONTEND_STATIONS = (
    Path(__file__).resolve().parents[3] / "apps" / "web" / "lib" / "catalog" / "stations.json"
)
MDAPI = "https://api.tidesandcurrents.noaa.gov/mdapi/prod/webapi/stations.json"
NDBC_ACTIVE = "https://www.ndbc.noaa.gov/activestations.xml"
NWS_POINTS = "https://api.weather.gov/points/{lat:.4f},{lon:.4f}"
HEADERS = {"User-Agent": "FishingReport/0.1 (contact@fishingrpt.com)"}

# Farther than this, a station no longer describes the spot well enough to show
MAX_KM = {"tides": 30.0, "waterTemperature": 40.0, "currents": 12.0, "waves": 60.0}


def distance_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def nearest(spot: dict, stations: list[dict], limit_km: float) -> dict | None:
    lat, lon = spot["coordinates"]["lat"], spot["coordinates"]["lon"]
    best = min(
        stations,
        key=lambda s: distance_km(lat, lon, s["lat"], s["lon"]),
        default=None,
    )
    if best is None:
        return None
    km = distance_km(lat, lon, best["lat"], best["lon"])
    if km > limit_km:
        return None
    return {**best, "distanceKm": round(km, 1)}


def noaa_stations(client: httpx.Client, kind: str) -> list[dict]:
    data = client.get(MDAPI, params={"type": kind}).raise_for_status().json()
    out = []
    for s in data["stations"]:
        entry = {"id": s["id"], "name": s["name"], "lat": float(s["lat"]), "lon": float(s["lng"])}
        if kind == "currentpredictions":
            entry["bin"] = s.get("currbin")
        out.append(entry)
    return out


def ndbc_buoys(client: httpx.Client) -> list[dict]:
    root = ET.fromstring(client.get(NDBC_ACTIVE).raise_for_status().text)
    return [
        {
            "id": s.get("id", "").upper(),
            "name": s.get("name", ""),
            "lat": float(s.get("lat", "nan")),
            "lon": float(s.get("lon", "nan")),
        }
        for s in root.iter("station")
        if s.get("met") == "y" and s.get("type") == "buoy"
    ]


def nws_gridpoint(client: httpx.Client, spot: dict) -> dict | None:
    c = spot["coordinates"]
    response = client.get(NWS_POINTS.format(lat=c["lat"], lon=c["lon"]))
    if response.status_code != 200:
        return None
    p = response.json()["properties"]
    return {"office": p["gridId"], "gridX": p["gridX"], "gridY": p["gridY"]}


def strip(station: dict | None, provider: str = "coops") -> dict | None:
    if station is None:
        return None
    out = {k: v for k, v in station.items() if k not in ("lat", "lon")}
    return {**out, "name": clean_name(out["name"]), "provider": provider}


def clean_name(name: str) -> str:
    """Make provider station names readable without changing what they describe."""
    # Some CO-OPS names are all capitals
    if name.isupper():
        name = name.title()
    # NDBC appends the CDIP buoy number: "Cape Henry, VA (147)"
    name = re.sub(r"\s*\(\d+\)$", "", name)
    # Current stations are offsets from a landmark: "Cape Henry Light, 2.2 miles southeast of"
    offset = re.match(r"^(.+?),\s*(.+\bof|between)$", name)
    if offset:
        where = offset.group(2)
        name = f"{where[0].upper()}{where[1:]} {offset.group(1)}"
    return name


def water_temperature(coops: dict | None, buoy: dict | None) -> dict | None:
    """The closer source; buoys report water temperature with their other observations."""
    if coops and (not buoy or coops["distanceKm"] <= buoy["distanceKm"]):
        return strip(coops)
    return strip(buoy, "ndbc")


def main() -> int:
    catalog = json.loads((LOCATIONS / "catalog.json").read_text())
    with httpx.Client(headers=HEADERS, timeout=60, follow_redirects=True) as client:
        tides = noaa_stations(client, "tidepredictions")
        temperature = noaa_stations(client, "watertemp")
        currents = noaa_stations(client, "currentpredictions")
        buoys = ndbc_buoys(client)
        result = {}
        for spot in catalog["spots"]:
            buoy = nearest(spot, buoys, MAX_KM["waves"])
            result[spot["id"]] = {
                "tides": strip(nearest(spot, tides, MAX_KM["tides"])),
                "waterTemperature": water_temperature(
                    nearest(spot, temperature, MAX_KM["waterTemperature"]), buoy
                ),
                "currents": strip(nearest(spot, currents, MAX_KM["currents"])),
                "waves": strip(buoy, "ndbc"),
                "nws": nws_gridpoint(client, spot),
            }
            print(spot["id"], json.dumps(result[spot["id"]]))
    text = json.dumps(result, indent=2) + "\n"
    (LOCATIONS / "stations.json").write_text(text)
    FRONTEND_STATIONS.write_text(text)
    return 0


if __name__ == "__main__":
    sys.exit(main())

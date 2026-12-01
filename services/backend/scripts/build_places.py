#!/usr/bin/env python3
"""Build the place index from NOAA stations, NDBC buoys, and curated spots.

Outputs:
- places.json: Full records with matched stations (bundled in Lambda)
- places-search.json: Compact records for browser search (served as static asset)

Run: python scripts/build_places.py
"""

from __future__ import annotations

import json
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

import httpx

from station_matcher import (
    StationCandidate,
    clean_station_name,
    match_all_stations,
)

ROOT = Path(__file__).resolve().parents[1]
LOCATIONS = ROOT / "src" / "fishingrpt" / "locations"
FRONTEND = ROOT.parents[1] / "apps" / "web" / "lib" / "catalog"

# NOAA/NWS APIs
MDAPI = "https://api.tidesandcurrents.noaa.gov/mdapi/prod/webapi/stations.json"
NDBC_ACTIVE = "https://www.ndbc.noaa.gov/activestations.xml"
NWS_POINTS = "https://api.weather.gov/points/{lat:.4f},{lon:.4f}"
HEADERS = {"User-Agent": "FishingReport/0.1 (contact@fishingrpt.com)"}


def fetch_noaa_stations(client: httpx.Client, kind: str) -> list[StationCandidate]:
    """Fetch stations from NOAA CO-OPS Metadata API."""
    print(f"  Fetching NOAA {kind} stations...")
    data = client.get(MDAPI, params={"type": kind}).raise_for_status().json()
    stations = []
    for s in data["stations"]:
        stations.append(
            StationCandidate(
                id=s["id"],
                name=clean_station_name(s["name"]),
                lat=float(s["lat"]),
                lon=float(s["lng"]),
                provider="coops",
                bin=s.get("currbin"),
            )
        )
    print(f"    Found {len(stations)} stations")
    return stations


def fetch_ndbc_buoys(client: httpx.Client) -> list[StationCandidate]:
    """Fetch active buoys from NDBC."""
    print("  Fetching NDBC buoys...")
    root = ET.fromstring(client.get(NDBC_ACTIVE).raise_for_status().text)
    buoys = []
    for s in root.iter("station"):
        if s.get("met") == "y" and s.get("type") == "buoy":
            buoys.append(
                StationCandidate(
                    id=s.get("id", "").upper(),
                    name=clean_station_name(s.get("name", "")),
                    lat=float(s.get("lat", "nan")),
                    lon=float(s.get("lon", "nan")),
                    provider="ndbc",
                )
            )
    print(f"    Found {len(buoys)} buoys")
    return buoys


def fetch_nws_grid(client: httpx.Client, lat: float, lon: float) -> dict | None:
    """Get NWS forecast grid point for a location."""
    response = client.get(NWS_POINTS.format(lat=lat, lon=lon))
    if response.status_code != 200:
        return None
    p = response.json()["properties"]
    return {"office": p["gridId"], "gridX": p["gridX"], "gridY": p["gridY"]}


def load_curated_spots() -> list[dict]:
    """Load the curated spots from the catalog."""
    catalog_path = LOCATIONS / "catalog.json"
    if not catalog_path.exists():
        return []
    return json.loads(catalog_path.read_text())["spots"]


def build_place_from_spot(
    spot: dict,
    tides: list[StationCandidate],
    currents: list[StationCandidate],
    water_temp: list[StationCandidate],
    buoys: list[StationCandidate],
    nws_cache: dict[tuple[float, float], dict | None],
    client: httpx.Client,
) -> dict:
    """Build a place entry from a curated spot."""
    lat, lon = spot["coordinates"]["lat"], spot["coordinates"]["lon"]

    # Get or fetch NWS grid
    grid_key = (round(lat, 2), round(lon, 2))
    if grid_key not in nws_cache:
        nws_cache[grid_key] = fetch_nws_grid(client, lat, lon)
    nws_grid = nws_cache[grid_key]

    # Match stations
    matches = match_all_stations(
        spot["name"], lat, lon, tides, currents, water_temp, buoys, nws_grid
    )

    # Convert matches to serializable format
    stations = {}
    for dataset, match in matches.items():
        if match:
            station_data = {
                "id": match.station.id,
                "name": match.station.name,
                "distanceKm": match.distance_km,
                "provider": match.station.provider,
                "confidence": match.confidence,
                "reason": match.reason,
            }
            if match.station.bin is not None:
                station_data["bin"] = match.station.bin
            stations[dataset] = station_data

    # Add NWS grid separately for the existing format
    if nws_grid:
        stations["nws"] = nws_grid

    return {
        "id": spot["id"],
        "name": spot["name"],
        "type": spot.get("type", "spot"),
        "coordinates": spot["coordinates"],
        "timezone": spot["timezone"],
        "cityName": spot.get("cityName"),
        "stateName": spot.get("stateName"),
        "stateCode": spot.get("stateCode"),
        "curated": True,
        "indexable": True,
        "stations": stations,
    }


def build_search_entry(place: dict) -> dict:
    """Create a compact entry for the search index."""
    return {
        "id": place["id"],
        "name": place["name"],
        "type": place["type"],
        "state": place.get("stateName"),
        "lat": place["coordinates"]["lat"],
        "lon": place["coordinates"]["lon"],
        "curated": place.get("curated", False),
    }


def main() -> int:
    print("Building place index...")

    with httpx.Client(headers=HEADERS, timeout=60, follow_redirects=True) as client:
        # Fetch station data
        print("\n1. Fetching station data from providers...")
        tides = fetch_noaa_stations(client, "tidepredictions")
        currents = fetch_noaa_stations(client, "currentpredictions")
        water_temp = fetch_noaa_stations(client, "watertemp")
        buoys = fetch_ndbc_buoys(client)

        # Load curated spots
        print("\n2. Loading curated spots...")
        spots = load_curated_spots()
        print(f"   Found {len(spots)} curated spots")

        # Build places
        print("\n3. Building place entries with station matches...")
        nws_cache: dict[tuple[float, float], dict | None] = {}
        places = []

        for spot in spots:
            place = build_place_from_spot(
                spot, tides, currents, water_temp, buoys, nws_cache, client
            )
            places.append(place)

            # Report matching confidence
            stations = place.get("stations", {})
            tide_conf = stations.get("tides", {}).get("confidence", "none")
            print(f"   {spot['id']}: tides={tide_conf}")

        # Write outputs
        print("\n4. Writing output files...")

        # Full place data for Lambda
        places_path = LOCATIONS / "places.json"
        places_text = json.dumps({"places": places}, indent=2) + "\n"
        places_path.write_text(places_text)
        print(f"   {places_path}: {len(places_text)} bytes")

        # Stations in existing format for backward compatibility
        # (excludes 'weather' which is not in the legacy Station model)
        stations_path = LOCATIONS / "stations.json"

        # Required dataset fields (must be present even if null)
        REQUIRED_DATASETS = ["tides", "currents", "waterTemperature", "waves"]
        # Convert snake_case keys to camelCase for frontend compatibility
        SNAKE_TO_CAMEL = {"water_temperature": "waterTemperature"}

        stations_data = {}
        for place in places:
            # Initialize all required fields to null
            spot_stations: dict[str, dict | None] = {k: None for k in REQUIRED_DATASETS}
            for k, v in place.get("stations", {}).items():
                # Exclude weather and filter to just legacy fields
                if k == "weather":
                    continue
                camel_key = SNAKE_TO_CAMEL.get(k, k)
                if isinstance(v, dict) and "id" in v:
                    legacy = {
                        kk: vv
                        for kk, vv in v.items()
                        if kk in ("id", "name", "distanceKm", "provider", "bin")
                    }
                    spot_stations[camel_key] = legacy
                elif k == "nws":
                    # Keep NWS grid as-is
                    spot_stations["nws"] = v
            stations_data[place["id"]] = spot_stations
        stations_text = json.dumps(stations_data, indent=2) + "\n"
        stations_path.write_text(stations_text)
        print(f"   {stations_path}: {len(stations_text)} bytes")

        # Compact search index for frontend
        search_path = FRONTEND / "places-search.json"
        search_entries = [build_search_entry(p) for p in places]
        search_text = json.dumps(search_entries) + "\n"
        search_path.write_text(search_text)
        print(f"   {search_path}: {len(search_text)} bytes")

        # Copy stations to frontend
        frontend_stations = FRONTEND / "stations.json"
        frontend_stations.write_text(stations_text)
        print(f"   {frontend_stations}: {len(stations_text)} bytes")

    print("\nDone!")
    return 0


if __name__ == "__main__":
    sys.exit(main())

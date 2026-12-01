"""Place types and water-body classes inferred from names.

Names are weak evidence. They decide place `type` for imported features and give the matcher a
secondary signal (ocean versus sheltered water). Anything uncertain is left as None and the
matcher then relies on distance and the land-crossing check. Curated entries can override both.
"""

from __future__ import annotations

import re

SpotTypeName = str  # inlet | beach | pier | bay | harbor | bridge | waterway | point

_WORD = re.compile(r"[a-z]+")


def words(name: str) -> set[str]:
    return set(_WORD.findall(name.lower()))


def place_type(name: str, feature_class: str | None) -> str:
    """Fishing-relevant type for an imported feature, from its name first, then GNIS class."""
    w = words(name)
    if w & {"inlet", "pass", "cut"}:
        return "inlet"
    if w & {"pier", "wharf", "jetty", "jetties"}:
        return "pier"
    if w & {"bridge", "causeway", "tunnel"}:
        return "bridge"
    if w & {"harbor", "harbour", "marina", "basin", "port"}:
        return "harbor"
    if w & {"beach", "shore", "shores", "strand"} or feature_class == "Beach":
        return "beach"
    if feature_class in ("Channel", "Gut"):
        return "waterway"
    if feature_class == "Cape" or w & {"point", "cape", "head", "neck"}:
        return "point"
    if feature_class == "Bay" or w & {"bay", "sound", "cove", "bayou", "lagoon"}:
        return "bay"
    return "waterway"


# Station and place names that say which water they are on. Ocean-facing: the open coast.
_OCEAN = {"ocean", "oceanfront", "atlantic", "pacific", "offshore", "surf", "gulf"}
_SHELTERED = {
    "bay",
    "river",
    "creek",
    "sound",
    "bayou",
    "canal",
    "narrows",
    "cove",
    "lagoon",
    "slough",
    "basin",
    "lake",
    "marsh",
    "thoroughfare",
    "intracoastal",
    "waterway",
    "landing",
    "ferry",
    "yacht",
    "club",
}


def water_body(name: str, place_kind: str | None = None) -> str | None:
    """'ocean', 'sheltered' or None (unknown / gateway such as an inlet mouth)."""
    w = words(name)
    if place_kind in ("inlet",):
        return None  # an inlet mouth borders both; the land check judges the other side
    if w & _OCEAN:
        return "ocean"
    if w & _SHELTERED:
        return "sheltered"
    if place_kind == "beach":
        return "ocean"
    if place_kind in ("bay", "harbor", "waterway"):
        return "sheltered"
    return None


def exposure(kind: str, name: str, override: str | None = None) -> str | None:
    """Whether open-ocean measurements (buoy waves, offshore water temperature) describe a place."""
    if override:
        return override
    w = words(name)
    # A beach or point can face a bay as easily as the ocean; only a curated entry says which
    if kind in ("beach", "point"):
        return "sheltered" if w & _SHELTERED else None
    if kind == "inlet":
        return "ocean"
    if kind == "pier":
        return "sheltered" if w & _SHELTERED else None
    if kind in ("bay", "harbor", "waterway", "bridge"):
        return "sheltered"
    return None

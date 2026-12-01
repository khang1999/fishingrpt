"""US coastal states (and DC), the scope of the catalog. Territories are not covered yet."""

from __future__ import annotations

# code -> name. Great Lakes states are excluded: no tides, different providers.
COASTAL_STATES: dict[str, str] = {
    "AL": "Alabama",
    "AK": "Alaska",
    "CA": "California",
    "CT": "Connecticut",
    "DE": "Delaware",
    "DC": "District of Columbia",
    "FL": "Florida",
    "GA": "Georgia",
    "HI": "Hawaii",
    "LA": "Louisiana",
    "ME": "Maine",
    "MD": "Maryland",
    "MA": "Massachusetts",
    "MS": "Mississippi",
    "NH": "New Hampshire",
    "NJ": "New Jersey",
    "NY": "New York",
    "NC": "North Carolina",
    "OR": "Oregon",
    "PA": "Pennsylvania",
    "RI": "Rhode Island",
    "SC": "South Carolina",
    "TX": "Texas",
    "VA": "Virginia",
    "WA": "Washington",
}
NAME_TO_CODE = {name: code for code, name in COASTAL_STATES.items()}


def slug(name: str) -> str:
    return name.lower().replace(" ", "-")


# Regions for rolling out curated pages. Mid-Atlantic first.
REGIONS: dict[str, list[str]] = {
    "mid-atlantic": ["NJ", "DE", "MD", "VA", "DC", "PA"],
    "southeast": ["NC", "SC", "GA", "FL"],
    "gulf": ["AL", "MS", "LA", "TX"],
    "northeast": ["ME", "NH", "MA", "RI", "CT", "NY"],
    "pacific": ["CA", "OR", "WA", "AK", "HI"],
}

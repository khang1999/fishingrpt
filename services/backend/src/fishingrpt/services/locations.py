"""Location service."""

from fishingrpt.models import Location, LocationSummary, Coordinates, NWSGridpoint

# Hardcoded initial location for development
RUDEE_INLET = Location(
    id="rudee-inlet",
    name="Rudee Inlet",
    region="Virginia Beach, VA",
    coordinates=Coordinates(lat=36.8317, lon=-75.9683),
    timezone="America/New_York",
    noaa_station_id="8639348",
    nws_gridpoint=NWSGridpoint(office="AKQ", grid_x=93, grid_y=83),
)

# Location catalog (will be loaded from file/S3 in production)
LOCATIONS: dict[str, Location] = {
    RUDEE_INLET.id: RUDEE_INLET,
}


class LocationService:
    """Service for location search and retrieval."""

    async def search(self, query: str, limit: int = 10) -> list[LocationSummary]:
        """Search locations by name."""
        query_lower = query.lower()
        results: list[LocationSummary] = []

        for location in LOCATIONS.values():
            if query_lower in location.name.lower() or query_lower in location.region.lower():
                results.append(
                    LocationSummary(
                        id=location.id,
                        name=location.name,
                        region=location.region,
                    )
                )
                if len(results) >= limit:
                    break

        return results

    async def get(self, location_id: str) -> Location | None:
        """Get location by ID."""
        return LOCATIONS.get(location_id)

    async def nearby(
        self, lat: float, lon: float, limit: int = 10
    ) -> list[LocationSummary]:
        """Find locations near coordinates."""
        # Simple implementation - return all locations for now
        # TODO: Implement distance-based sorting
        return [
            LocationSummary(id=loc.id, name=loc.name, region=loc.region)
            for loc in list(LOCATIONS.values())[:limit]
        ]

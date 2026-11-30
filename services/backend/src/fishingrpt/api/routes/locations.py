"""Location endpoints."""

from fastapi import APIRouter, HTTPException, Query

from fishingrpt.models import Location, LocationSummary
from fishingrpt.services.locations import LocationService

router = APIRouter(prefix="/locations", tags=["locations"])

# Service instance (will be injected via dependency in production)
location_service = LocationService()


@router.get("/search", response_model=list[LocationSummary])
async def search_locations(
    q: str = Query(..., min_length=2, description="Search query"),
    limit: int = Query(10, ge=1, le=50, description="Maximum results"),
) -> list[LocationSummary]:
    """Search for fishing locations."""
    return await location_service.search(q, limit=limit)


@router.get("/{location_id}", response_model=Location)
async def get_location(location_id: str) -> Location:
    """Get location details by ID."""
    location = await location_service.get(location_id)
    if not location:
        raise HTTPException(status_code=404, detail="Location not found")
    return location


@router.get("/nearby", response_model=list[LocationSummary])
async def nearby_locations(
    lat: float = Query(..., ge=-90, le=90),
    lon: float = Query(..., ge=-180, le=180),
    limit: int = Query(10, ge=1, le=50),
) -> list[LocationSummary]:
    """Find locations near coordinates."""
    return await location_service.nearby(lat, lon, limit=limit)

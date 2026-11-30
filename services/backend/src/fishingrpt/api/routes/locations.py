"""Location and forecast endpoints, one per dataset so the report loads each independently."""

from functools import cache

from fastapi import APIRouter, Depends, HTTPException

from fishingrpt.cache import create_cache
from fishingrpt.locations import get_spot
from fishingrpt.models import (
    AstronomyData,
    DatasetAvailable,
    DatasetUnavailable,
    Spot,
    TideData,
    WaterData,
    WeatherData,
)
from fishingrpt.services.datasets import DatasetFailedError, DatasetService

router = APIRouter(prefix="/locations", tags=["locations"])


@cache
def get_service() -> DatasetService:
    return DatasetService(create_cache())


def spot_or_404(spot_id: str) -> Spot:
    spot = get_spot(spot_id)
    if spot is None:
        raise HTTPException(status_code=404, detail="Location not found")
    return spot


Service = Depends(get_service)
SpotParam = Depends(spot_or_404)


@router.get("/{spot_id}", response_model=Spot)
async def location(spot: Spot = SpotParam) -> Spot:
    return spot


@router.get("/{spot_id}/tides", response_model=DatasetAvailable[TideData] | DatasetUnavailable)
async def tides(spot: Spot = SpotParam, service: DatasetService = Service) -> object:
    try:
        return await service.tides(spot)
    except DatasetFailedError as e:
        raise HTTPException(status_code=502, detail=str(e)) from e


@router.get("/{spot_id}/astronomy", response_model=DatasetAvailable[AstronomyData])
async def astronomy(spot: Spot = SpotParam, service: DatasetService = Service) -> object:
    return await service.astronomy(spot)


@router.get("/{spot_id}/weather", response_model=DatasetAvailable[WeatherData] | DatasetUnavailable)
async def weather(spot: Spot = SpotParam, service: DatasetService = Service) -> object:
    try:
        return await service.weather(spot)
    except DatasetFailedError as e:
        raise HTTPException(status_code=502, detail=str(e)) from e


@router.get("/{spot_id}/water", response_model=DatasetAvailable[WaterData] | DatasetUnavailable)
async def water(spot: Spot = SpotParam, service: DatasetService = Service) -> object:
    try:
        return await service.water(spot)
    except DatasetFailedError as e:
        raise HTTPException(status_code=502, detail=str(e)) from e

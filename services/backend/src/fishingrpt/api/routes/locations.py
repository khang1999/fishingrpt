"""Location and forecast endpoints, one per dataset so the report loads each independently."""

from functools import cache
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Response

from fishingrpt.api.caching import cache_control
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


def cached[D: DatasetAvailable[Any] | DatasetUnavailable](
    response: Response, service: DatasetService, result: D
) -> D:
    response.headers["Cache-Control"] = cache_control(result, service.clock())
    return result


@router.get("/{spot_id}", response_model=Spot)
async def location(response: Response, spot: Spot = SpotParam) -> Spot:
    response.headers["Cache-Control"] = "public, max-age=3600"
    return spot


@router.get("/{spot_id}/tides", response_model=DatasetAvailable[TideData] | DatasetUnavailable)
async def tides(
    response: Response, spot: Spot = SpotParam, service: DatasetService = Service
) -> object:
    try:
        return cached(response, service, await service.tides(spot))
    except DatasetFailedError as e:
        raise HTTPException(status_code=502, detail=str(e)) from e


@router.get("/{spot_id}/astronomy", response_model=DatasetAvailable[AstronomyData])
async def astronomy(
    response: Response, spot: Spot = SpotParam, service: DatasetService = Service
) -> object:
    return cached(response, service, await service.astronomy(spot))


@router.get("/{spot_id}/weather", response_model=DatasetAvailable[WeatherData] | DatasetUnavailable)
async def weather(
    response: Response, spot: Spot = SpotParam, service: DatasetService = Service
) -> object:
    try:
        return cached(response, service, await service.weather(spot))
    except DatasetFailedError as e:
        raise HTTPException(status_code=502, detail=str(e)) from e


@router.get("/{spot_id}/water", response_model=DatasetAvailable[WaterData] | DatasetUnavailable)
async def water(
    response: Response, spot: Spot = SpotParam, service: DatasetService = Service
) -> object:
    try:
        return cached(response, service, await service.water(spot))
    except DatasetFailedError as e:
        raise HTTPException(status_code=502, detail=str(e)) from e

"""Location and forecast endpoints, one per dataset so the report loads each independently."""

from functools import cache
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Response

from fishingrpt.api.caching import cache_control
from fishingrpt.cache import create_cache
from fishingrpt.locations import get_spot
from fishingrpt.metrics import emit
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
        emit("LocationNotFound")
        raise HTTPException(status_code=404, detail="Location not found")
    return spot


Service = Depends(get_service)
SpotParam = Depends(spot_or_404)


def cached[D: DatasetAvailable[Any] | DatasetUnavailable](
    response: Response, service: DatasetService, dataset: str, result: D
) -> D:
    now = service.clock()
    response.headers["Cache-Control"] = cache_control(result, now)
    # What an HTTP 200 cannot say: is the data fresh, and did we have to fall back to old data
    if isinstance(result, DatasetAvailable):
        emit(
            "DataAgeSeconds",
            (now - result.meta.fetched_at).total_seconds(),
            "Seconds",
            dataset=dataset,
        )
        if result.status == "stale":
            emit("StaleServed", dataset=dataset)
    else:
        emit("DatasetUnavailable", dataset=dataset)
    return result


def failed(dataset: str, error: DatasetFailedError) -> HTTPException:
    emit("DatasetFailed", dataset=dataset)
    return HTTPException(status_code=502, detail=str(error))


@router.get("/{spot_id}", response_model=Spot)
async def location(response: Response, spot: Spot = SpotParam) -> Spot:
    response.headers["Cache-Control"] = "public, max-age=3600"
    return spot


@router.get("/{spot_id}/tides", response_model=DatasetAvailable[TideData] | DatasetUnavailable)
async def tides(
    response: Response, spot: Spot = SpotParam, service: DatasetService = Service
) -> object:
    try:
        return cached(response, service, "tides", await service.tides(spot))
    except DatasetFailedError as e:
        raise failed("tides", e) from e


@router.get("/{spot_id}/astronomy", response_model=DatasetAvailable[AstronomyData])
async def astronomy(
    response: Response, spot: Spot = SpotParam, service: DatasetService = Service
) -> object:
    return cached(response, service, "astronomy", await service.astronomy(spot))


@router.get("/{spot_id}/weather", response_model=DatasetAvailable[WeatherData] | DatasetUnavailable)
async def weather(
    response: Response, spot: Spot = SpotParam, service: DatasetService = Service
) -> object:
    try:
        return cached(response, service, "weather", await service.weather(spot))
    except DatasetFailedError as e:
        raise failed("weather", e) from e


@router.get("/{spot_id}/water", response_model=DatasetAvailable[WaterData] | DatasetUnavailable)
async def water(
    response: Response, spot: Spot = SpotParam, service: DatasetService = Service
) -> object:
    try:
        return cached(response, service, "water", await service.water(spot))
    except DatasetFailedError as e:
        raise failed("water", e) from e

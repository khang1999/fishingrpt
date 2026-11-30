"""Forecast endpoints."""

from fastapi import APIRouter, HTTPException

from fishingrpt.models import Forecast, TideData, WeatherData, AstronomyData
from fishingrpt.services.forecast import ForecastService
from fishingrpt.services.locations import LocationService

router = APIRouter(tags=["forecast"])

# Services (will be injected via dependency in production)
location_service = LocationService()
forecast_service = ForecastService()


@router.get("/locations/{location_id}/forecast", response_model=Forecast)
async def get_forecast(location_id: str) -> Forecast:
    """Get complete fishing forecast for a location."""
    location = await location_service.get(location_id)
    if not location:
        raise HTTPException(status_code=404, detail="Location not found")

    return await forecast_service.get_forecast(location)


@router.get("/locations/{location_id}/tides", response_model=TideData)
async def get_tides(location_id: str) -> TideData:
    """Get tide data for a location."""
    location = await location_service.get(location_id)
    if not location:
        raise HTTPException(status_code=404, detail="Location not found")

    tides = await forecast_service.get_tides(location)
    if not tides:
        raise HTTPException(status_code=404, detail="Tide data not available for this location")
    return tides


@router.get("/locations/{location_id}/weather", response_model=WeatherData)
async def get_weather(location_id: str) -> WeatherData:
    """Get weather forecast for a location."""
    location = await location_service.get(location_id)
    if not location:
        raise HTTPException(status_code=404, detail="Location not found")

    weather = await forecast_service.get_weather(location)
    if not weather:
        raise HTTPException(status_code=404, detail="Weather data not available")
    return weather


@router.get("/locations/{location_id}/astronomy", response_model=AstronomyData)
async def get_astronomy(location_id: str) -> AstronomyData:
    """Get astronomy/solunar data for a location."""
    location = await location_service.get(location_id)
    if not location:
        raise HTTPException(status_code=404, detail="Location not found")

    astronomy = await forecast_service.get_astronomy(location)
    if not astronomy:
        raise HTTPException(status_code=404, detail="Astronomy data not available")
    return astronomy

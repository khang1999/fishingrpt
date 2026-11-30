"""Forecast aggregation service."""

from datetime import datetime, timezone

from fishingrpt.models import (
    Location,
    Forecast,
    ForecastMeta,
    TideData,
    WeatherData,
    AstronomyData,
    DataSource,
)


class ForecastService:
    """Service for assembling forecasts from multiple providers."""

    async def get_forecast(self, location: Location) -> Forecast:
        """Get complete forecast for a location."""
        now = datetime.now(timezone.utc)
        warnings: list[str] = []

        # Fetch data from providers (concurrently in production)
        tides = await self.get_tides(location)
        weather = await self.get_weather(location)
        astronomy = await self.get_astronomy(location)

        # Build metadata
        sources: dict[str, DataSource] = {}

        if tides:
            sources["tides"] = DataSource(
                provider="NOAA CO-OPS",
                fetched_at=tides.fetched_at,
                cached=False,
            )
        else:
            warnings.append("Tide data not available")

        if weather:
            sources["weather"] = DataSource(
                provider="NWS",
                fetched_at=weather.fetched_at,
                cached=False,
            )
        else:
            warnings.append("Weather data not available")

        if astronomy:
            sources["astronomy"] = DataSource(
                provider="Calculated",
                fetched_at=astronomy.calculated_at,
                cached=False,
            )

        meta = ForecastMeta(
            generated_at=now,
            timezone=location.timezone,
            sources=sources,
            warnings=warnings,
        )

        return Forecast(
            location=location,
            meta=meta,
            tides=tides,
            weather=weather,
            astronomy=astronomy,
        )

    async def get_tides(self, location: Location) -> TideData | None:
        """Get tide data for a location."""
        if not location.noaa_station_id:
            return None

        # TODO: Implement NOAA provider
        # For now, return None (not connected)
        return None

    async def get_weather(self, location: Location) -> WeatherData | None:
        """Get weather data for a location."""
        if not location.nws_gridpoint:
            return None

        # TODO: Implement NWS provider
        # For now, return None (not connected)
        return None

    async def get_astronomy(self, location: Location) -> AstronomyData | None:
        """Get astronomy/solunar data for a location."""
        # TODO: Implement astronomy calculations
        # For now, return None (not connected)
        return None

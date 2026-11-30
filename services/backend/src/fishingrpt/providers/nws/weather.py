"""NWS weather provider."""

import re
from datetime import datetime, timezone
from typing import Any

from fishingrpt.providers.base import Provider, ProviderError
from fishingrpt.models import WeatherData, HourlyWeather, DailyForecast

NWS_API_BASE = "https://api.weather.gov"

# Wind direction to degrees mapping
WIND_DIRECTIONS = {
    "N": 0, "NNE": 22, "NE": 45, "ENE": 67,
    "E": 90, "ESE": 112, "SE": 135, "SSE": 157,
    "S": 180, "SSW": 202, "SW": 225, "WSW": 247,
    "W": 270, "WNW": 292, "NW": 315, "NNW": 337,
}


class NWSWeatherProvider(Provider):
    """Provider for NWS weather forecasts."""

    name = "NWS"

    async def fetch(
        self,
        office: str,
        grid_x: int,
        grid_y: int,
    ) -> WeatherData:
        """Fetch weather forecast for a grid point."""
        now = datetime.now(timezone.utc)
        grid_id = f"{office}/{grid_x},{grid_y}"

        # Fetch hourly forecast
        hourly = await self._fetch_hourly(office, grid_x, grid_y)

        # Fetch daily forecast
        daily = await self._fetch_daily(office, grid_x, grid_y)

        # Determine validity range
        valid_from = hourly[0].time if hourly else now
        valid_to = hourly[-1].time if hourly else now

        return WeatherData(
            grid_id=grid_id,
            hourly=hourly,
            daily=daily,
            fetched_at=now,
            valid_from=valid_from,
            valid_to=valid_to,
        )

    async def _fetch_hourly(
        self,
        office: str,
        grid_x: int,
        grid_y: int,
    ) -> list[HourlyWeather]:
        """Fetch hourly forecast."""
        url = f"{NWS_API_BASE}/gridpoints/{office}/{grid_x},{grid_y}/forecast/hourly"
        response = await self._request("GET", url)
        data = response.json()

        periods = data.get("properties", {}).get("periods", [])
        hourly: list[HourlyWeather] = []

        for period in periods:
            wind_speed = self._parse_wind_speed(period.get("windSpeed", "0 mph"))
            wind_dir = period.get("windDirection", "N")

            hourly.append(
                HourlyWeather(
                    time=datetime.fromisoformat(period["startTime"]),
                    temperature=period["temperature"],
                    wind_speed=wind_speed,
                    wind_gust=None,  # Not always available
                    wind_direction=wind_dir,
                    wind_degrees=WIND_DIRECTIONS.get(wind_dir, 0),
                    condition=period.get("shortForecast", ""),
                    icon=period.get("icon", ""),
                    precip_probability=period.get("probabilityOfPrecipitation", {}).get("value"),
                )
            )

        return hourly

    async def _fetch_daily(
        self,
        office: str,
        grid_x: int,
        grid_y: int,
    ) -> list[DailyForecast]:
        """Fetch daily forecast."""
        url = f"{NWS_API_BASE}/gridpoints/{office}/{grid_x},{grid_y}/forecast"
        response = await self._request("GET", url)
        data = response.json()

        periods = data.get("properties", {}).get("periods", [])
        daily: list[DailyForecast] = []

        for period in periods:
            start_time = datetime.fromisoformat(period["startTime"])

            daily.append(
                DailyForecast(
                    date=start_time.strftime("%Y-%m-%d"),
                    name=period.get("name", ""),
                    high_temp=period["temperature"] if period.get("isDaytime") else None,
                    low_temp=period["temperature"] if not period.get("isDaytime") else None,
                    condition=period.get("shortForecast", ""),
                    precip_probability=period.get("probabilityOfPrecipitation", {}).get("value"),
                    wind_speed=period.get("windSpeed", ""),
                    wind_direction=period.get("windDirection", ""),
                )
            )

        return daily

    def _parse_wind_speed(self, wind_str: str) -> int:
        """Parse wind speed from NWS format (e.g., '10 mph' or '10 to 15 mph')."""
        # Match patterns like "10 mph" or "10 to 15 mph"
        match = re.search(r"(\d+)(?:\s+to\s+(\d+))?\s*mph", wind_str, re.IGNORECASE)
        if match:
            # If range, return the higher value
            if match.group(2):
                return int(match.group(2))
            return int(match.group(1))
        return 0

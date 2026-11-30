"""NOAA CO-OPS tide data provider."""

from datetime import datetime, timezone, timedelta
from typing import Any

from fishingrpt.providers.base import Provider, ProviderError
from fishingrpt.models import TideData, TideEvent, TidePoint, TideType

NOAA_API_BASE = "https://api.tidesandcurrents.noaa.gov/api/prod/datagetter"


class NOAATideProvider(Provider):
    """Provider for NOAA CO-OPS tide predictions."""

    name = "NOAA CO-OPS"

    async def fetch(
        self,
        station_id: str,
        begin_date: datetime | None = None,
        end_date: datetime | None = None,
    ) -> TideData:
        """Fetch tide predictions for a station."""
        now = datetime.now(timezone.utc)
        begin = begin_date or now
        end = end_date or (now + timedelta(days=7))

        # Fetch high/low events
        events = await self._fetch_hilo(station_id, begin, end)

        # Fetch continuous predictions
        continuous = await self._fetch_continuous(station_id, begin, end)

        return TideData(
            station_id=station_id,
            station_name=f"Station {station_id}",  # TODO: Get from metadata
            datum="MLLW",
            events=events,
            continuous=continuous,
            fetched_at=now,
            valid_from=begin,
            valid_to=end,
        )

    async def _fetch_hilo(
        self,
        station_id: str,
        begin: datetime,
        end: datetime,
    ) -> list[TideEvent]:
        """Fetch high/low tide events."""
        params = self._build_params(station_id, begin, end, interval="hilo")
        response = await self._request("GET", NOAA_API_BASE, params=params)
        data = response.json()

        if "error" in data:
            raise ProviderError(self.name, data["error"]["message"])

        predictions = data.get("predictions", [])
        events: list[TideEvent] = []

        for pred in predictions:
            event_time = datetime.fromisoformat(pred["t"].replace(" ", "T"))
            events.append(
                TideEvent(
                    time=event_time,
                    height=float(pred["v"]),
                    type=TideType.HIGH if pred["type"] == "H" else TideType.LOW,
                )
            )

        return events

    async def _fetch_continuous(
        self,
        station_id: str,
        begin: datetime,
        end: datetime,
    ) -> list[TidePoint]:
        """Fetch hourly tide predictions."""
        params = self._build_params(station_id, begin, end, interval="h")
        response = await self._request("GET", NOAA_API_BASE, params=params)
        data = response.json()

        if "error" in data:
            raise ProviderError(self.name, data["error"]["message"])

        predictions = data.get("predictions", [])
        points: list[TidePoint] = []

        for pred in predictions:
            point_time = datetime.fromisoformat(pred["t"].replace(" ", "T"))
            points.append(
                TidePoint(
                    time=point_time,
                    height=float(pred["v"]),
                )
            )

        return points

    def _build_params(
        self,
        station_id: str,
        begin: datetime,
        end: datetime,
        interval: str,
    ) -> dict[str, Any]:
        """Build NOAA API parameters."""
        return {
            "product": "predictions",
            "station": station_id,
            "begin_date": begin.strftime("%Y%m%d"),
            "end_date": end.strftime("%Y%m%d"),
            "datum": "MLLW",
            "units": "english",
            "time_zone": "gmt",
            "format": "json",
            "interval": interval,
        }

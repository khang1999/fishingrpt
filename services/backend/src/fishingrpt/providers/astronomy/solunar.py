"""Astronomy and solunar calculations."""

from datetime import datetime, timezone, timedelta

from fishingrpt.models import (
    AstronomyData,
    DailyAstronomy,
    MoonPhase,
    MoonPhaseName,
    SunEvents,
    MoonEvents,
    SolunarPeriod,
    SolunarPeriodType,
    SolunarTrigger,
)

# Note: astronomy_engine will be used for actual calculations
# This is a placeholder implementation


class AstronomyProvider:
    """Provider for astronomy and solunar calculations."""

    name = "Calculated"

    async def fetch(
        self,
        lat: float,
        lon: float,
        tz: str,
        begin_date: datetime | None = None,
        end_date: datetime | None = None,
    ) -> AstronomyData:
        """Calculate astronomy data for a location."""
        now = datetime.now(timezone.utc)
        begin = begin_date or now
        end = end_date or (now + timedelta(days=7))

        days: list[DailyAstronomy] = []
        current = begin.replace(hour=0, minute=0, second=0, microsecond=0)

        while current <= end:
            day_data = self._calculate_day(lat, lon, current)
            days.append(day_data)
            current += timedelta(days=1)

        return AstronomyData(
            coordinates=(lat, lon),
            timezone=tz,
            days=days,
            calculated_at=now,
        )

    def _calculate_day(self, lat: float, lon: float, date: datetime) -> DailyAstronomy:
        """Calculate astronomy data for a single day."""
        # TODO: Use astronomy_engine for actual calculations
        # This is placeholder data

        moon_phase = self._calculate_moon_phase(date)
        sun_events = self._calculate_sun_events(lat, lon, date)
        moon_events = self._calculate_moon_events(lat, lon, date)
        solunar_periods = self._calculate_solunar_periods(moon_events, moon_phase)

        return DailyAstronomy(
            date=date.strftime("%Y-%m-%d"),
            moon_phase=moon_phase,
            sun=sun_events,
            moon=moon_events,
            solunar_periods=solunar_periods,
        )

    def _calculate_moon_phase(self, date: datetime) -> MoonPhase:
        """Calculate moon phase for a date."""
        # Placeholder - will use astronomy_engine
        return MoonPhase(
            name=MoonPhaseName.WAXING_GIBBOUS,
            illumination=0.75,
            age=10.0,
        )

    def _calculate_sun_events(
        self, lat: float, lon: float, date: datetime
    ) -> SunEvents:
        """Calculate sun rise/set times."""
        # Placeholder - will use astronomy_engine
        return SunEvents(
            rise=date.replace(hour=6, minute=52),
            set=date.replace(hour=16, minute=48),
            transit=date.replace(hour=11, minute=50),
        )

    def _calculate_moon_events(
        self, lat: float, lon: float, date: datetime
    ) -> MoonEvents:
        """Calculate moon rise/set times."""
        # Placeholder - will use astronomy_engine
        return MoonEvents(
            rise=date.replace(hour=14, minute=23),
            set=date.replace(hour=3, minute=12),
            transit=date.replace(hour=21, minute=47),
        )

    def _calculate_solunar_periods(
        self, moon: MoonEvents, phase: MoonPhase
    ) -> list[SolunarPeriod]:
        """Calculate solunar fishing periods."""
        periods: list[SolunarPeriod] = []

        # Rating based on moon phase (1-5)
        rating = self._phase_to_rating(phase)

        # Major periods around moon transit (2 hours)
        if moon.transit:
            periods.append(
                SolunarPeriod(
                    start=moon.transit - timedelta(hours=1),
                    end=moon.transit + timedelta(hours=1),
                    type=SolunarPeriodType.MAJOR,
                    trigger=SolunarTrigger.MOON_TRANSIT,
                    rating=rating,
                )
            )

        # Minor periods around moonrise/moonset (1 hour)
        if moon.rise:
            periods.append(
                SolunarPeriod(
                    start=moon.rise - timedelta(minutes=30),
                    end=moon.rise + timedelta(minutes=30),
                    type=SolunarPeriodType.MINOR,
                    trigger=SolunarTrigger.MOONRISE,
                    rating=rating,
                )
            )

        if moon.set:
            periods.append(
                SolunarPeriod(
                    start=moon.set - timedelta(minutes=30),
                    end=moon.set + timedelta(minutes=30),
                    type=SolunarPeriodType.MINOR,
                    trigger=SolunarTrigger.MOONSET,
                    rating=rating,
                )
            )

        return periods

    def _phase_to_rating(self, phase: MoonPhase) -> int:
        """Convert moon phase to solunar rating (1-5)."""
        # New moon and full moon are strongest
        if phase.name in (MoonPhaseName.NEW_MOON, MoonPhaseName.FULL_MOON):
            return 5
        elif phase.name in (MoonPhaseName.FIRST_QUARTER, MoonPhaseName.LAST_QUARTER):
            return 3
        else:
            return 2 + int(phase.illumination * 2)

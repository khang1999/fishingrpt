"""Command-line interface."""

import argparse
import sys


def main() -> int:
    """CLI entry point."""
    parser = argparse.ArgumentParser(
        prog="fishingrpt",
        description="Fishing Report CLI",
    )
    subparsers = parser.add_subparsers(dest="command", help="Commands")

    # serve command
    serve_parser = subparsers.add_parser("serve", help="Start development server")
    serve_parser.add_argument("--host", default="0.0.0.0", help="Host to bind to")
    serve_parser.add_argument("--port", type=int, default=8000, help="Port to bind to")
    serve_parser.add_argument("--reload", action="store_true", help="Enable auto-reload")

    # fetch command (for testing providers)
    fetch_parser = subparsers.add_parser("fetch", help="Fetch data from provider")
    fetch_parser.add_argument("provider", choices=["tides", "weather", "astronomy"])
    fetch_parser.add_argument("--location", default="rudee-inlet", help="Location ID")

    args = parser.parse_args()

    if args.command == "serve":
        import uvicorn
        uvicorn.run(
            "fishingrpt.api.main:app",
            host=args.host,
            port=args.port,
            reload=args.reload,
        )
        return 0

    elif args.command == "fetch":
        import asyncio
        asyncio.run(_fetch_command(args.provider, args.location))
        return 0

    else:
        parser.print_help()
        return 1


async def _fetch_command(provider: str, location_id: str) -> None:
    """Execute fetch command."""
    from fishingrpt.services.locations import LocationService

    location_service = LocationService()
    location = await location_service.get(location_id)

    if not location:
        print(f"Location not found: {location_id}")
        return

    if provider == "tides":
        from fishingrpt.providers.noaa import NOAATideProvider
        p = NOAATideProvider()
        if location.noaa_station_id:
            data = await p.fetch(location.noaa_station_id)
            print(data.model_dump_json(indent=2))
        else:
            print("No NOAA station for this location")

    elif provider == "weather":
        from fishingrpt.providers.nws import NWSWeatherProvider
        p = NWSWeatherProvider()
        if location.nws_gridpoint:
            data = await p.fetch(
                location.nws_gridpoint.office,
                location.nws_gridpoint.grid_x,
                location.nws_gridpoint.grid_y,
            )
            print(data.model_dump_json(indent=2))
        else:
            print("No NWS gridpoint for this location")

    elif provider == "astronomy":
        from fishingrpt.providers.astronomy import AstronomyProvider
        p = AstronomyProvider()
        data = await p.fetch(
            location.coordinates.lat,
            location.coordinates.lon,
            location.timezone,
        )
        print(data.model_dump_json(indent=2))


if __name__ == "__main__":
    sys.exit(main())

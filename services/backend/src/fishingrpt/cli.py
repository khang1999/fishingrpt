"""Command-line interface."""

import argparse
import asyncio
import sys


def main() -> int:
    parser = argparse.ArgumentParser(prog="fishingrpt", description="Fishing Report CLI")
    subparsers = parser.add_subparsers(dest="command", help="Commands")

    serve = subparsers.add_parser("serve", help="Start the development server")
    serve.add_argument("--host", default="127.0.0.1", help="Host to bind to")
    serve.add_argument("--port", type=int, default=8000, help="Port to bind to")
    serve.add_argument("--reload", action="store_true", help="Enable auto-reload")

    fetch = subparsers.add_parser("fetch", help="Fetch one dataset and print the API response")
    fetch.add_argument("dataset", choices=["tides", "astronomy", "weather", "water"])
    fetch.add_argument("--location", default="rudee-inlet", help="Spot id from the catalog")

    args = parser.parse_args()

    if args.command == "serve":
        import uvicorn

        uvicorn.run("fishingrpt.api.main:app", host=args.host, port=args.port, reload=args.reload)
        return 0
    if args.command == "fetch":
        return asyncio.run(_fetch(args.dataset, args.location))
    parser.print_help()
    return 1


async def _fetch(dataset: str, spot_id: str) -> int:
    from fishingrpt.cache import create_cache
    from fishingrpt.locations import get_spot
    from fishingrpt.services.datasets import DatasetFailedError, DatasetService

    spot = get_spot(spot_id)
    if spot is None:
        print(f"Unknown location: {spot_id}", file=sys.stderr)
        return 1
    service = DatasetService(create_cache())
    try:
        result = await getattr(service, dataset)(spot)
    except DatasetFailedError as e:
        print(f"{dataset} failed: {e}", file=sys.stderr)
        return 1
    print(result.model_dump_json(by_alias=True, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())

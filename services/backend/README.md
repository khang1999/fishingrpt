# Fishing Report Backend

Python modular monolith for coastal fishing forecasts.

## Development

### Prerequisites

- Python 3.12+
- [uv](https://github.com/astral-sh/uv) (recommended) or pip

### Setup

```bash
cd services/backend
python3 -m venv .venv
.venv/bin/pip install -e ".[dev]"
```

### Run locally

```bash
.venv/bin/uvicorn fishingrpt.api.main:app --reload --port 8000
```

### Test

```bash
.venv/bin/pytest
```

### Build the Lambda package

```bash
python3 scripts/build_lambda.py     # writes .build/lambda/fishingrpt-api.zip
```

Or from the repo root: `./deploy.sh build`.

### Fetch data from providers (CLI)

```bash
.venv/bin/fishingrpt fetch tides --location rudee-inlet     # also astronomy, weather, water
```

### Run the frontend against the local API

```bash
.venv/bin/uvicorn fishingrpt.api.main:app --port 8000
cd ../../apps/web && NEXT_PUBLIC_FORECAST_API_URL=http://localhost:8000 bun dev
```

Without `NEXT_PUBLIC_FORECAST_API_URL` the frontend uses its demonstration data.

## API Endpoints

Each dataset has its own endpoint so the report loads and fails section by section. Responses
match the frontend contract in `apps/web/lib/types` (SI units, UTC instants, `null` for missing
values) and are wrapped as `{status: "available" | "stale", meta, data}` or
`{status: "unavailable", reason}`.

| Endpoint | Description |
|----------|-------------|
| `GET /health` | Health check |
| `GET /v1/locations/{id}` | Location details |
| `GET /v1/locations/{id}/tides` | Tide events and curve (NOAA CO-OPS) |
| `GET /v1/locations/{id}/astronomy` | Sun, moon and solunar periods (calculated) |
| `GET /v1/locations/{id}/weather` | Hourly and daily forecast and alerts (NWS) |
| `GET /v1/locations/{id}/water` | Water temperature, waves and tidal currents (CO-OPS, NDBC) |

An unknown location returns 404. A provider failure with no cached copy returns 502; with a
cached copy the response is served with `status: "stale"`.

## Locations and stations

`data/catalog/curated.json` is the only hand-edited list of locations. A build pipeline turns it,
NOAA station metadata, USGS GNIS and Census data into `src/fishingrpt/locations/places.json`
(about 11,500 places, each with matched tide, current, water temperature and wave stations and an NWS
grid) and the files the site reads:

```bash
cd services/backend && pip install -e ".[catalog]"
python -m fishingrpt.catalog build            # offline and deterministic, from committed snapshots
python -m fishingrpt.catalog build --check    # fails if committed outputs are stale (CI)
python -m fishingrpt.catalog fetch            # refresh the snapshots (network)
```

The API serves every place in `places.json`. Places outside the curated list are served dynamically
by the site at `/place/?id=...`. See [docs/CATALOG.md](../../docs/CATALOG.md) for tiers, how stations are
matched and how to add curated places. Tests fail if a generated file drifts.

## Project Structure

```
src/fishingrpt/
├── api/              # FastAPI routes
├── providers/        # NOAA CO-OPS, NDBC, NWS clients and astronomy calculation
├── models/           # Pydantic models mirroring the frontend contract
├── services/         # Dataset assembly, caching and stale fallback
├── catalog/          # Catalog build pipeline (python -m fishingrpt.catalog)
├── locations/        # Generated places and station lookup (places.json)
├── cache/            # Caching (local/S3)
├── handlers/         # Lambda entry point
└── config.py         # Settings (FISHINGRPT_* environment variables)
```

## Deployment

The backend is deployed to AWS Lambda via API Gateway. See `/infra/terraform` for infrastructure.

```bash
# Lambda handler entry point
fishingrpt.handlers.lambda_handler:handler
```

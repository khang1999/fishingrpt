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

The frontend catalog in `apps/web/lib/catalog` is the source of truth for locations. After
changing it, regenerate the backend copy and the station lookup:

```bash
cd apps/web && bun scripts/export-catalog.ts       # writes src/fishingrpt/locations/catalog.json
cd services/backend && .venv/bin/python scripts/resolve_stations.py
```

`resolve_stations.py` picks the nearest NOAA tide, water temperature and current stations, NDBC
buoy and NWS forecast gridpoint for each location and writes `src/fishingrpt/locations/stations.json`
plus the copy the Data sources page reads. Tests fail if either generated file drifts.

## Project Structure

```
src/fishingrpt/
├── api/              # FastAPI routes
├── providers/        # NOAA CO-OPS, NDBC, NWS clients and astronomy calculation
├── models/           # Pydantic models mirroring the frontend contract
├── services/         # Dataset assembly, caching and stale fallback
├── locations/        # Generated catalog and station lookup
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

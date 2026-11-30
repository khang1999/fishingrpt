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
# Fetch tide data
fishingrpt fetch tides --location rudee-inlet

# Fetch weather data
fishingrpt fetch weather --location rudee-inlet

# Fetch astronomy data
fishingrpt fetch astronomy --location rudee-inlet
```

## API Endpoints

| Endpoint | Description |
|----------|-------------|
| `GET /health` | Health check |
| `GET /v1/locations/search?q=...` | Search locations |
| `GET /v1/locations/{id}` | Get location details |
| `GET /v1/locations/{id}/forecast` | Complete forecast |
| `GET /v1/locations/{id}/tides` | Tide data only |
| `GET /v1/locations/{id}/weather` | Weather data only |
| `GET /v1/locations/{id}/astronomy` | Astronomy/solunar data only |

## Project Structure

```
src/fishingrpt/
├── api/              # FastAPI routes
├── providers/        # External data sources
│   ├── noaa/         # NOAA CO-OPS tides
│   ├── nws/          # NWS weather
│   └── astronomy/    # Solunar calculations
├── models/           # Pydantic data models
├── services/         # Business logic
├── cache/            # Caching (local/S3)
├── handlers/         # Lambda entry point
└── config.py         # Settings
```

## Deployment

The backend is deployed to AWS Lambda via API Gateway. See `/infra/terraform` for infrastructure.

```bash
# Lambda handler entry point
fishingrpt.handlers.lambda_handler:handler
```

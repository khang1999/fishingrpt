# Fishing Report

Coastal fishing forecast dashboard for fishingrpt.com

## Architecture

```
fishingrpt/
├── apps/
│   └── web/                    # Next.js frontend
├── services/
│   └── backend/                # Python FastAPI backend
│       └── src/fishingrpt/
│           ├── api/            # FastAPI routes
│           ├── providers/      # NOAA, NWS, astronomy
│           ├── models/         # Pydantic data models
│           ├── services/       # Business logic
│           ├── cache/          # Local/S3 caching
│           └── handlers/       # Lambda entry point
├── data/
│   └── locations/              # Location catalog
├── sample-data/                # API documentation
├── infra/
│   └── terraform/              # AWS infrastructure
└── docs/
```

## Development

### Prerequisites

- [Bun](https://bun.sh) 1.0+ (frontend)
- [Python](https://python.org) 3.12+ (backend)
- [uv](https://github.com/astral-sh/uv) (recommended for Python)
- [Docker](https://docker.com) (optional)

### Quick start

```bash
# Install frontend dependencies
bun install

# Start frontend
bun dev

# Start backend (in another terminal)
cd services/backend
uv venv && source .venv/bin/activate
uv pip install -e ".[dev]"
uvicorn fishingrpt.api.main:app --reload --port 8000
```

### Docker

```bash
docker compose up --build
```

| Service | URL |
|---------|-----|
| Website | http://localhost:3000 |
| API | http://localhost:8000 |
| Swagger | http://localhost:8000/docs |

## API Endpoints

| Endpoint | Description |
|----------|-------------|
| `GET /health` | Health check |
| `GET /v1/locations/search?q=...` | Search locations |
| `GET /v1/locations/{id}` | Location details |
| `GET /v1/locations/{id}/forecast` | Complete forecast |
| `GET /v1/locations/{id}/tides` | Tide data |
| `GET /v1/locations/{id}/weather` | Weather forecast |
| `GET /v1/locations/{id}/astronomy` | Solunar periods |

## Data sources

| Source | Data | Documentation |
|--------|------|---------------|
| NOAA CO-OPS | Tides | [sample-data/DATA_SCHEMA.md](sample-data/DATA_SCHEMA.md) |
| NWS | Weather | [sample-data/DATA_SCHEMA.md](sample-data/DATA_SCHEMA.md) |
| Astronomy Engine | Solunar | Calculated locally |

## Roadmap

- [x] Project scaffold
- [x] Python backend with FastAPI
- [x] Pydantic data models
- [x] Provider interfaces (NOAA, NWS, astronomy)
- [x] Cache abstraction (local/S3)
- [x] Terraform infrastructure
- [ ] NOAA tide integration
- [ ] NWS weather integration
- [ ] Solunar calculations
- [ ] Dashboard UI
- [ ] Production deployment

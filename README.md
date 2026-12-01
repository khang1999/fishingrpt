# Fishing Report

Coastal fishing forecast dashboard for fishingrpt.com

## Architecture

```
fishingrpt/
├── apps/
│   └── web/                    # Next.js frontend
├── services/
│   └── backend/                # Python FastAPI backend (modular monolith)
│       ├── src/fishingrpt/     # Application package
│       └── scripts/            # Lambda packaging
├── design/
│   └── brand/                  # Logo files, brand colors and the script that builds them
├── data/
│   └── catalog/                # Curated places, snapshots, overrides, coverage reports
├── sample-data/                # API documentation
├── infra/
│   └── terraform/              # AWS infrastructure
├── deploy.sh                   # Build and deploy the backend to AWS
└── docs/
    ├── PRODUCT_SPEC.md         # Product and forecast report source of truth
    ├── NAVIGATION_SPEC.md      # Homepage, navigation and app shell source of truth
    ├── CATALOG.md              # Location tiers, station matching, adding places
    └── ANALYTICS.md            # GA4, PostHog, consent, and dashboards
```

The two specs are the source of truth for product and frontend decisions. [docs/NAVIGATION_SPEC.md](docs/NAVIGATION_SPEC.md) governs the app shell, homepage, search, map and URLs. [docs/PRODUCT_SPEC.md](docs/PRODUCT_SPEC.md) governs everything else. Where anything else in the repository disagrees with them, the specs win.

## Prerequisites

- [Node.js](https://nodejs.org) 22 (see `.nvmrc`)
- [Bun](https://bun.sh) 1.x
- Python 3.12
- [Docker](https://docker.com) (optional, for the full stack in containers)

## Run locally

### 1. Frontend

```bash
bun install          # first time only, from the repo root
bun dev              # http://localhost:3000
bun run test         # frontend unit tests (vitest)
bun run build        # static export to apps/web/out
```

Next.js 15 needs Node 22. With `nvm` installed, run `nvm use` in the repo root. Node 18 fails with a `require() of ES Module` error.

Forecasts come from a deterministic demonstration dataset in `apps/web/fixtures`, shifted onto the current week by the mock adapter. After changing the catalog or `apps/web/scripts/fixtures/config.ts`, regenerate it with `bun run --cwd apps/web fixtures`; a test fails if the committed fixtures drift from the generator.

Simulate provider behavior on any location page with `?mock=`, comma separated: `slow`, `fail-<dataset>`, `flaky-<dataset>` (fails on load, retry succeeds), `stale-<dataset>`, `unavailable-<dataset>`. Datasets are `tides`, `astronomy`, `weather`, `water`, or `all`.

### 2. Backend

```bash
cd services/backend
python3 -m venv .venv
.venv/bin/pip install -e ".[dev]"     # first time only
.venv/bin/uvicorn fishingrpt.api.main:app --reload --port 8000
```

| URL | What |
|-----|------|
| http://localhost:8000/health | Health check |
| http://localhost:8000/docs | Swagger UI (development only) |
| http://localhost:8000/v1/locations/search?q=rudee | Location search |
| http://localhost:8000/v1/locations/rudee-inlet/forecast | Forecast (tides and weather pending) |

Run the tests:

```bash
cd services/backend
.venv/bin/pytest
```

### Docker (both services)

```bash
docker compose up --build
```

| Service | URL |
|---------|-----|
| Website | http://localhost:3000 |
| API | http://localhost:8000 |

## Environments and workflow

| Environment | Where | How it updates |
|-------------|-------|----------------|
| Dev | Your machine: `bun dev`, or `docker compose up` | Edit and refresh |
| Staging | CloudFront URL (unlisted, `noindex`) | Push to the `staging` branch; the site deploys automatically |
| Prod | fishingrpt.com | Pull request from `staging` into `main`; rebuilt from `main` every morning |

```bash
git switch -c my-feature              # develop and check locally
git push -u origin my-feature
git switch staging && git merge my-feature && git push   # deploys staging
# review staging, then open a pull request: staging -> main
gh pr create --base main --head staging
```

`main` is protected: no direct pushes, no force pushes, and a pull request must come from
`staging` with CI passing. Only `main` reaches production, so unfinished work on a feature
branch or on `staging` never does. The staging deploy ships the site only; run
`./deploy.sh staging` to deploy API changes there. Details in [infra/README.md](infra/README.md#environments).

## Build and deploy the backend

The backend ships to AWS Lambda as a zip file, the same approach as macropuzzles.

```bash
./deploy.sh build        # builds services/backend/.build/lambda/fishingrpt-api.zip, no AWS calls
./deploy.sh staging      # Terraform apply, upload code, smoke test
./deploy.sh prod         # same, with confirmation
```

`staging` and `prod` refuse to run until Terraform remote state is enabled. See [infra/README.md](infra/README.md).

## API endpoints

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
- [x] Lambda packaging and deploy script
- [x] Terraform infrastructure
- [ ] NOAA tide integration
- [ ] NWS weather integration
- [ ] Solunar calculations
- [ ] Dashboard UI
- [ ] Production deployment

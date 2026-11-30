# Fishing Report

Coastal fishing forecast dashboard for fishingrpt.com

## Architecture

```
fishingrpt/
├── apps/
│   └── web/              # Next.js frontend
├── services/
│   └── api/              # FastAPI backend
├── sample-data/          # API documentation & sample responses
└── docs/                 # Design documentation
```

## Development

### Prerequisites

- [Bun](https://bun.sh) 1.0+
- [Python](https://python.org) 3.12+
- [Docker](https://docker.com) (optional)

### Quick start

```bash
# Install frontend dependencies
bun install

# Start frontend
bun dev

# Start backend (in another terminal)
cd services/api
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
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

## Data sources

| Source | Data | Documentation |
|--------|------|---------------|
| NOAA CO-OPS | Tides | [sample-data/DATA_SCHEMA.md](sample-data/DATA_SCHEMA.md) |
| NWS | Weather | [sample-data/DATA_SCHEMA.md](sample-data/DATA_SCHEMA.md) |
| Astronomical | Solunar | Calculated locally |

## Roadmap

- [x] Project scaffold
- [x] Next.js + FastAPI setup
- [x] Docker Compose
- [ ] NOAA tide integration
- [ ] NWS weather integration
- [ ] Solunar calculations
- [ ] Dashboard UI
- [ ] Production deployment

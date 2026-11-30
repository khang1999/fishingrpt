FROM python:3.12-slim

# Install uv
COPY --from=ghcr.io/astral-sh/uv:latest /uv /bin/uv

WORKDIR /app

# Copy project files (README.md is referenced by pyproject.toml)
COPY pyproject.toml README.md ./
COPY src/ src/

# Install dependencies
RUN uv pip install --system -e .

# Default command for development
CMD ["uvicorn", "fishingrpt.api.main:app", "--host", "0.0.0.0", "--port", "8000", "--reload"]

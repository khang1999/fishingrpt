"""Cache-Control for dataset responses, so browsers and any CDN in front of the API
reuse a response instead of repeating the request."""

from datetime import datetime

from pydantic import BaseModel

from fishingrpt.models import DatasetAvailable, DatasetUnavailable

# Even long-lived datasets are revalidated this often, so a refresh on the server
# reaches clients soon after
MAX_AGE_SECONDS = 900
STALE_MAX_AGE_SECONDS = 60
UNAVAILABLE_MAX_AGE_SECONDS = 3600


def cache_control(result: DatasetAvailable[BaseModel] | DatasetUnavailable, now: datetime) -> str:
    if isinstance(result, DatasetUnavailable):
        return f"public, max-age={UNAVAILABLE_MAX_AGE_SECONDS}"
    # A stale copy means the provider just failed; ask again soon
    if result.status == "stale":
        return f"public, max-age={STALE_MAX_AGE_SECONDS}"
    remaining = int((result.meta.expires_at - now).total_seconds())
    return f"public, max-age={max(0, min(remaining, MAX_AGE_SECONDS))}, stale-while-revalidate=60"

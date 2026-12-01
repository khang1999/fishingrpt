# Load tests

[k6](https://k6.io) scenarios for the deployed API and site. Run them against staging before
any production launch. They send real traffic through CloudFront to Lambda and, on a cold
cache, to NOAA and NWS, so keep to the scales below and avoid pointing them at production.

```bash
export BASE_URL=https://d2q2lgy7z7kqaa.cloudfront.net   # the site; the API is <site>/api
tests/load/run.sh warm                                   # prime every dataset
VUS=100 WARM=1 tests/load/run.sh capacity                # warm cache
tests/load/run.sh cold && VUS=100 tests/load/run.sh capacity   # cold cache
```

Install k6 from the [releases page](https://github.com/grafana/k6/releases) (a single binary) and
set `K6=/path/to/k6` if it is not on `PATH`. `run.sh` needs the AWS CLI with the `khangnguyen`
profile for `cold` and `stampede` (CloudFront invalidation, S3 and CloudWatch).

## Scenarios

| Scenario | Command | What it validates |
|---|---|---|
| 10, 50, 100, 500 concurrent visitors | `VUS=10 run.sh capacity` (then 50, 100, 500) | Capacity. Each visitor opens report pages: four parallel dataset requests, then a 1 to 3 second pause. |
| Same location repeatedly | `run.sh same-location` | Edge cache effectiveness: hit rate and cached latency. |
| Different locations | `run.sh different-locations` | Backend scalability when the edge cannot help. |
| Places from the whole index | `run.sh full-index` | Searchable places that were never requested (dynamic `/place/` pages): first visit reaches Lambda and does the one-off NWS grid lookup. Ids come from `apps/web/public/places-search.json`. |
| Invalid ids | `run.sh invalid-ids` | Unknown, malformed and upper-case ids answer a quick 4xx with no provider call. Run it against the site and, with `API_URL`, against the API directly (the edge filter hides most of them). |
| Expired cache under concurrent load | `run.sh stampede` | One burst for one URL after `cold`. Compares Lambda invocations with the number of requests. |
| NOAA or NWS unavailable | `run.sh outage` (`HANG=1` for a provider that never answers) | Stale data served from cache, and clean 502s when nothing is cached. Runs a local backend. |
| Search engine crawling | `RATE=20 run.sh crawler` | Every sitemap page at a steady rate with a crawler user agent. |

Run each of the capacity, same-location and different-locations scenarios warm (`WARM=1` or
after `run.sh warm`) and cold (after `run.sh cold`) and keep the results apart. `run.sh` writes
each run's k6 summary to `tests/load/results/` (ignored by git).

## Acceptance targets

These are proposed engineering targets, not measured results. `lib.js` turns them into k6
thresholds, so a run exits non-zero when one is missed.

| Measure | Target | How it is measured |
|---|---|---|
| Successful requests | at least 99.9% | `api_user_failed`: requests still failed after the site's retries (429, 502, 503, 504: three attempts, as in `apps/web/lib/api/http.ts`). `api_first_try_failed` is the same without retries; `RETRY=0` turns the retries off. |
| Cached API p95 latency | 200 ms or less | `api_cached_ms`: responses CloudFront reports as `Hit` or `RefreshHit` in `X-Cache` |
| Uncached API p95 latency | 2 s or less | `api_uncached_ms`: everything else |
| Warm-cache hit rate | 90% or more | `api_cache_hit`, checked on warm runs of the popular locations only |

Latency includes the network between the machine running k6 and CloudFront, so run from a
well-connected host, and treat the 200 ms target as a measure of that path rather than of
CloudFront alone.

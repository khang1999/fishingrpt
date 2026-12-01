# Infrastructure

Terraform configuration for AWS deployment.

## Architecture

```
                      ┌──────────────────────────────┐
 visitors ───────────▶│  CloudFront (CDN + SSL)      │
                      │  /*      static site         │
                      │  /api/*  cached API          │
                      └───────┬──────────────┬───────┘
                              │              │ cache miss only
                              ▼              ▼
                     ┌─────────────┐  ┌─────────────┐   ┌─────────────┐
                     │  S3 bucket  │  │ API Gateway │──▶│   Lambda    │──▶ NOAA, NWS, NDBC
                     │ (Next.js)   │  │ (HTTP API)  │   │  (FastAPI)  │    (and an S3 cache)
                     └─────────────┘  └─────────────┘   └─────────────┘
```

The site calls the API at `<site>/api/v1/locations/<id>/<dataset>`, the same origin as the page.
Most requests end at CloudFront. Only a cache miss reaches Lambda, and Lambda goes to the data
providers only when its own dataset cache has expired.

## The shared AWS account

Fishing Report is deployed to the `khangnguyen` AWS account, which also hosts other projects.
The conventions that keep projects apart:

- **Names.** Every resource is prefixed `fishingrpt-<stage>-` and tagged `Project=fishingrpt`
  (`Project=shared` for the baseline), so cost reports and the console filter cleanly by project.
- **State.** One shared bucket and lock table, one key per project and stage:
  `fishingrpt/staging/terraform.tfstate`, `fishingrpt/prod/terraform.tfstate`. Another project
  uses its own prefix, e.g. `otherproject/prod/terraform.tfstate`.
- **Account guard.** The AWS provider has `allowed_account_ids`, so a wrong `--profile` (this
  machine also has `macropuzzles`, a different account) fails instead of deploying there.
- **GitHub Actions.** The account has one OIDC provider, created by the baseline. Each project
  creates its own deploy role that trusts it, scoped to that project's repository and resources.
- **Access.** Day-to-day deploys should use an IAM user or role limited to this project's
  resources, not the account's administrator credentials (see "Credentials" below).

## Prerequisites

1. AWS CLI profile `khangnguyen` (`aws configure --profile khangnguyen`), then check it:
   `aws sts get-caller-identity --profile khangnguyen`. The `Account` it prints is the value for
   `aws_account_id`.
2. Terraform >= 1.5.0
3. Domain `fishingrpt.com` configured in Route 53 (for production)

## First-time setup

### 1. Apply the account baseline (once per account, not per project)

Creates the shared state bucket and lock table, the GitHub OIDC provider and, optionally, a
monthly cost alert. Use an administrator profile.

```bash
cd infra/terraform/account-baseline
terraform init
terraform apply -var aws_account_id=<12-digit id> -var budget_email=you@example.com
```

If this account's baseline already exists (another project applied it), skip this step and use
its `state_bucket_name` output.

### 2. Enable remote state

Set `aws_account_id` in `staging.tfvars` and `prod.tfvars`, then uncomment the `backend "s3"`
block in `infra/terraform/main.tf` with the bucket name from step 1:

```hcl
backend "s3" {
  bucket         = "khangnguyen-terraform-state-<account id>"
  region         = "us-east-1"
  dynamodb_table = "terraform-locks"
  encrypt        = true
  profile        = "khangnguyen"
}
```

### 3. Initialize and apply

Each project and stage has its own state file, selected with `-backend-config`. `deploy.sh`
does this for you; by hand:

```bash
cd infra/terraform
terraform init -reconfigure -backend-config="key=fishingrpt/staging/terraform.tfstate"
terraform plan -var-file=staging.tfvars
terraform apply -var-file=staging.tfvars
```

### Credentials

`aws configure` stores keys in `~/.aws/credentials`, outside the repository; never put them in a
`.env` file or commit them. Prefer an IAM user (or IAM Identity Center) over the root user, turn
on MFA, and rotate keys you have pasted anywhere. Once the first deploy works, a deploy user
limited to `fishingrpt-*` resources is a better daily credential than administrator access.

## Environments

| Environment | Site | API |
|-------------|------|-----|
| staging | CloudFront URL | CloudFront URL + `/api` |
| prod | fishingrpt.com | fishingrpt.com/api |

Changes move feature branch > `staging` > `main`:

- Pushing `staging` runs `.github/workflows/staging-deploy.yml`, which builds and uploads the
  site to staging. Its IAM role (`fishingrpt-staging-site-deploy`) trusts only the `staging`
  branch and can touch only the staging bucket and distribution. API changes still go out with
  `./deploy.sh staging`.
- `main` is protected. A pull request into it must come from `staging` (the CI job
  `promotion-guard`) and pass CI. Merging does not deploy by itself; production updates in the
  daily rebuild (`site-rebuild.yml`, whose role trusts only `main`) or on demand:
  Actions > Daily site rebuild > Run workflow, or `./deploy.sh prod`.
- The repository variables `STAGING_SITE_DEPLOY_ROLE_ARN`, `STAGING_SITE_BUCKET`,
  `STAGING_DISTRIBUTION_ID`, `STAGING_API_URL` and `STAGING_SITE_URL` come from the staging
  Terraform outputs (`site_deploy_role_arn`, `site_bucket`, `cloudfront_distribution_id`,
  `site_api_url`, `site_url`).

## Custom domains

Before enabling custom domains:

1. Create ACM certificate for `fishingrpt.com` and `*.fishingrpt.com`
2. Update `certificate_arn` in `prod.tfvars`
3. Update `site_domain` in `prod.tfvars` (the API is served under `/api`, so it needs no domain
   of its own)
4. Apply and configure DNS records

## Deployment

```bash
./deploy.sh staging    # or prod
```

This applies Terraform, uploads the Lambda code, builds the site with
`NEXT_PUBLIC_FORECAST_API_URL` set to `<site>/api`, syncs it to S3 and invalidates
CloudFront. It then checks that pages load, that `/about` redirects to `/about/`, that a
missing page returns 404, and that the API answers through CloudFront.

### API caching

The `/api/*` behavior in `modules/frontend` puts the API behind the site's CloudFront cache.

- **Cache key: the path.** A response depends only on the location and the dataset, both in the
  path. Query strings, cookies and headers are neither forwarded nor part of the key, so
  `?x=1` cannot create new cache entries or bypass the cache. If an endpoint ever takes a
  parameter that changes its response, add it to the cache policy in the same change.
- **Lifetime.** The API sets `Cache-Control` from each dataset's expiry (at most 15 minutes,
  one minute after a failed provider refresh). The policy keeps any response for at least
  30 seconds, so a burst at the moment of expiry is served from cache, and CloudFront sends
  concurrent misses for the same URL to the origin once.
- **Edge filter.** `modules/frontend/api-viewer-request.js` maps `/api/...` to the API's own
  paths and answers every path that is not a location or one of its four datasets with 404 at
  the edge, so made-up URLs never reach Lambda. Test it with
  `node --test infra/terraform/modules/frontend/api-viewer-request.test.mjs`.
- **Limits.** The API Gateway URL still works directly, uncached, behind a throttle
  (`api_throttle_rate`, `api_throttle_burst`). Failed responses (5xx) are not cached for long.
  CloudFront replaces a 403 or 404 from any origin with the site's HTML 404 page, which the
  site treats as "could not be loaded" either way.
- **Invalidation.** A deploy invalidates `/*`, which includes the API, so a new backend version
  is never answered from old cached responses. To empty only the API cache, invalidate `/v1/*`:
  entries are stored under the path the edge function rewrites to, not under `/api/...`.
- **Errors.** CloudFront keeps a 502, 503 or 504 for one second instead of its default ten, so a
  momentary overload is not served to everyone, and the site's retry reaches a recovered API.

### Static site routing

The site is a Next.js static export with trailing slashes, so `/about/` is stored as
`about/index.html`. S3 behind Origin Access Control has no directory index, so the CloudFront
Function in `modules/frontend/viewer-request.js` serves `/path/` from `path/index.html` and
redirects `/path` to `/path/`. Missing objects return the exported `404.html` with status 404.
Test the function with `node --test infra/terraform/modules/frontend/viewer-request.test.mjs`.

### Indexing

Only production builds with a live API (`NEXT_PUBLIC_SITE_ENV=production`, which `deploy.sh prod`
sets) are indexable. Staging and demonstration builds serve `noindex` on every page and a
`robots.txt` that disallows everything.

### Analytics

Production site builds (`./deploy.sh prod` and `./deploy.sh site prod`) embed the public GA4 and
PostHog client tokens. Staging builds do not. Events are still sent only after a visitor on
`fishingrpt.com` allows analytics. See [docs/ANALYTICS.md](../docs/ANALYTICS.md).

### Daily site rebuild

Location pages include a prerendered 7-day tide table, so the production site is rebuilt every
morning by `.github/workflows/site-rebuild.yml`. It runs `./deploy.sh site prod` with an IAM role
that can only sync the site bucket and invalidate its distribution; GitHub assumes it through
OIDC, so no AWS keys are stored in GitHub.

1. Apply prod (`./deploy.sh prod`). `github_repository` in `prod.tfvars` creates the deploy role,
   which trusts the account baseline's GitHub OIDC provider.
2. Add repository variables from the Terraform outputs: `SITE_DEPLOY_ROLE_ARN`
   (`site_deploy_role_arn`), `SITE_BUCKET`, `DISTRIBUTION_ID`, `API_URL` and `SITE_URL`.
3. Run the workflow once from the Actions tab to check it.

The rebuild deploys the current `main`, so anything merged there reaches production by the
next morning.

## Operations

### Monitoring

`modules/monitoring` creates, per environment, an SNS topic (`alert_email` subscribes to it) and
CloudWatch alarms. It is created only when `alert_email` is set in `prod.tfvars` or the command line.
Confirm the subscription email AWS sends, or no alert is delivered.

Alarms watch what visitors get, not only whether the server answers. HTTP 200 does not mean a
valid forecast: with a provider down the API serves cached data, and a provider can answer with
nothing usable.

| Alarm | Fires when | Why |
|---|---|---|
| `lambda-errors` | 5 unhandled errors in 5 min | Bugs. Provider failures are 502s, not errors. |
| `lambda-throttles` | 10 throttles for 10 min | Concurrency exhausted by a spike or crawler |
| `lambda-duration` | p95 above 70% of the timeout for 15 min | A provider is slow and refreshes are being cut off |
| `api-5xx`, `cloudfront-5xx-rate` | 20 API 5xx for 10 min; more than 5% of visitor responses for 15 min | Visitors are seeing errors |
| `dataset-failed` | 10 failures for 15 min | Provider down and nothing cached to fall back on |
| `stale-served` | 50 stale responses in 30 min | A provider will not refresh; reports are aging |
| `dataset-invalid` | 5 in 15 min | A provider answered with no tide predictions or no hourly weather |
| `weather-data-age`, `tides-data-age` | Weather over 6 h old, tides over 36 h old | Freshness of what is actually served |

The last four come from custom metrics the API prints in CloudWatch Embedded Metric Format
(`FishingReport` namespace, `FISHINGRPT_EMIT_METRICS=1` in Lambda). Missing data is treated as not
breaching: a quiet site does not alarm.

A budget (`monthly_budget_usd`, 25 in prod) alerts at 50%, 80% and 100% of actual spend, for
resources tagged `Project`. **Activate `Project` as a cost allocation tag** in the Billing console, or
the budget sees nothing. Tags take up to a day to appear.

**Production health check.** `.github/workflows/prod-health.yml` runs `scripts/health-check.mjs`
every 30 minutes against `https://fishingrpt.com` and fails, notifying the repository's watchers,
when any of these is wrong:

- a canary curated location's tides are missing, over 36 hours old, do not cover now or show no
  tide in the next 24 hours;
- a canary's weather is over 6 hours old or has no hourly values near now;
- a dynamic place (served by the API at `/place/`) does not return a valid forecast;
- a curated location page is missing or has no current dated tide table in its HTML;
- the indexing signals are wrong: `/place/` lost its `noindex`, `robots.txt` blocks `/place/` or the
  whole site or has no `Sitemap` line, or the sitemap is nearly empty, lacks the flagship page or
  lists a dynamic URL;
- the search index (`/places-search.json`) is missing or too small.

GitHub disables scheduled workflows in a repository with no activity for 60 days; the daily site
rebuild also keeps it alive. Run `node --test scripts/health-check.test.mjs` for its tests.

### Failed builds never replace the live site

`deploy.sh` runs `bun run validate-build` on the finished `out/` directory before it uploads
anything. In production it fails when an indexable page has no tide table with current dates, so a
provider outage during the daily rebuild leaves yesterday's site live. The sync to S3 and the
CloudFront invalidation happen only after it passes, and the script then runs the health check.

### S3 cache lifecycle

The data bucket's cache is rebuilt from the providers, so it expires on its own: NOAA, NDBC and NWS
forecast entries after 3 days, NWS grid lookups (`cache/nws/point/`) after 120 days (they are read
with a 30-day TTL and are the expensive request). Incomplete multipart uploads are aborted after a
day. Lambda code versions beyond the latest five expire after 30 days.

### Cache stampede

Concurrent requests for one expired entry could each call the provider. Three layers already limit
that, and no distributed lock was added:

1. CloudFront sends concurrent misses for one URL to the origin once, and holds a response at least
   30 seconds.
2. Within a Lambda instance, concurrent requests for one cache key share a single provider call.
3. A stale entry is served while one request refreshes it, and a failed refresh backs off, so a
   provider outage is not hammered.

What remains: separate Lambda instances can each refresh the same key when the edge cache is empty.
For the same key that costs a few duplicate provider calls, not a flood. A lock in S3 or DynamoDB would
add a request to every miss and a new failure mode, to remove a cost no test has shown to matter.
Measure before changing it: `tests/load/run.sh stampede` after `cold` compares Lambda
invocations with requests sent. If it shows more than a handful, add a DynamoDB conditional-write
lock then, not before.

### CloudFront Function allowlist

The edge function only validates the shape of a location id. It does not hold a list of ids.
Generating an allowlist (a CloudFront KeyValueStore) would stop unknown ids reaching Lambda, but the
API already answers them with a quick 404 that makes no provider call, and a 11,500-entry store
would have to be updated whenever the catalog changed. Not justified by any measured problem.

### Estimated operating costs

Estimates, not measurements. Monthly, for production at low traffic, in addition to what the site
already costs (S3, CloudFront, Lambda and API Gateway scale with visitors and are cents at a few
thousand visits).

| Item | Estimate |
|---|---|
| 10 standard CloudWatch alarms | $1.00 (the first 10 are free on some accounts) |
| Custom metrics | $0.30 per metric series, charged once something emits it. About $1 to $3 when healthy, up to about $9 while providers are failing |
| AWS Budgets | Free (the first two) |
| SNS email | Free |
| Extra S3 cache objects | Under $0.10. Per-place entries are a few KB and expire in days |
| Health check and rebuild | Free GitHub Actions minutes at this size (about 50 short runs a day) |

Roughly **$2 to $5 a month** for monitoring in normal operation. A dynamic place costs a CloudFront
and Lambda request on first view, then one provider call per dataset per cache lifetime; the NWS
grid lookup is made once per place per 30 days.

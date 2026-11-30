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

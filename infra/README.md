# Infrastructure

Terraform configuration for AWS deployment.

## Architecture

```
┌─────────────────┐     ┌─────────────────┐
│   CloudFront    │     │  API Gateway    │
│   (CDN + SSL)   │     │   (HTTP API)    │
└────────┬────────┘     └────────┬────────┘
         │                       │
         ▼                       ▼
┌─────────────────┐     ┌─────────────────┐
│    S3 Bucket    │     │     Lambda      │
│  (Next.js SSG)  │     │   (FastAPI)     │
└─────────────────┘     └─────────────────┘
```

## Prerequisites

1. AWS CLI configured with profile `fishingrpt`
2. Terraform >= 1.5.0
3. Domain `fishingrpt.com` configured in Route 53 (for production)

## First-time setup

### 1. Bootstrap Terraform state backend

```bash
cd infra/terraform/backend-bootstrap
terraform init
terraform apply
```

### 2. Enable remote state

Uncomment the `backend "s3"` block in `infra/terraform/main.tf`:

```hcl
backend "s3" {
  bucket         = "fishingrpt-terraform-state"
  region         = "us-east-1"
  dynamodb_table = "fishingrpt-terraform-locks"
  encrypt        = true
  profile        = "fishingrpt"
}
```

### 3. Initialize and apply

Each stage has its own state file, selected with `-backend-config` when initializing.
`deploy.sh` does this for you; by hand:

```bash
cd infra/terraform
terraform init -reconfigure -backend-config="key=staging/terraform.tfstate"
terraform plan -var-file=staging.tfvars
terraform apply -var-file=staging.tfvars
```

## Environments

| Environment | Site | API |
|-------------|------|-----|
| staging | CloudFront URL | API Gateway URL |
| prod | fishingrpt.com | api.fishingrpt.com |

## Custom domains

Before enabling custom domains:

1. Create ACM certificate for `fishingrpt.com` and `*.fishingrpt.com`
2. Update `certificate_arn` in `prod.tfvars`
3. Update `site_domain` and `api_domain` in `prod.tfvars`
4. Apply and configure DNS records

## Deployment

```bash
./deploy.sh staging    # or prod
```

This applies Terraform, uploads the Lambda code, builds the site with
`NEXT_PUBLIC_FORECAST_API_URL` set to the deployed API, syncs it to S3 and invalidates
CloudFront. It then checks that pages load, that `/about` redirects to `/about/`, and that
a missing page returns 404.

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

1. Apply prod (`./deploy.sh prod`). `github_repository` in `prod.tfvars` creates the GitHub OIDC
   provider and the role.
2. Add repository variables from the Terraform outputs: `SITE_DEPLOY_ROLE_ARN`
   (`site_deploy_role_arn`), `SITE_BUCKET`, `DISTRIBUTION_ID`, `API_URL` and `SITE_URL`.
3. Run the workflow once from the Actions tab to check it.

The rebuild deploys the current `main`, so anything merged there reaches production by the
next morning.

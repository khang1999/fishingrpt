#!/bin/bash

# Deploy Fishing Report to AWS with Terraform: the API (Lambda + API Gateway)
# and the static site (S3 + CloudFront)
#
# Usage:
#   ./deploy.sh build        # Build the Lambda zip only (no AWS calls)
#   ./deploy.sh staging      # Terraform apply, upload Lambda code and site, smoke test
#   ./deploy.sh prod         # Same as staging, with confirmation
#   ./deploy.sh site <stage> # Rebuild and upload only the static site (daily rebuild)
#
# Prerequisites for staging/prod:
#   - AWS CLI profile "khangnguyen" (the shared account; see infra/README.md)
#   - Account baseline applied and the state backend enabled (see infra/README.md)
#
# Site mode reads SITE_BUCKET, DISTRIBUTION_ID, API_URL and SITE_URL from the
# environment when set, falling back to Terraform outputs. API_URL is the API as the site
# uses it, <site>/api, which CloudFront caches (Terraform output site_api_url). CI sets
# FISHINGRPT_AWS_PROFILE="" to use the credentials already in the environment.

set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
AWS_PROFILE="${FISHINGRPT_AWS_PROFILE-khangnguyen}"
PROFILE_ARGS=()
[ -n "$AWS_PROFILE" ] && PROFILE_ARGS=(--profile "$AWS_PROFILE")
REGION="us-east-1"
TF_DIR="$ROOT/infra/terraform"
ZIP="$ROOT/services/backend/.build/lambda/fishingrpt-api.zip"

usage() {
    sed -n '3,19p' "$0" | sed 's/^# \{0,1\}//'
    exit 1
}

tf_output() {
    terraform -chdir="$TF_DIR" output -raw "$1"
}

# Each stage keeps its own state file in the shared backend bucket
tf_init() {
    terraform -chdir="$TF_DIR" init -input=false -reconfigure -backend-config="key=fishingrpt/$1/terraform.tfstate"
}

build_lambda() {
    echo "================================================"
    echo "  Building Lambda package"
    echo "================================================"
    python3 "$ROOT/services/backend/scripts/build_lambda.py"
}

require_remote_state() {
    # The S3 backend block is commented out until bootstrap is complete.
    # Refuse to deploy with local state, which would be lost or diverge.
    if ! grep -qE '^[[:space:]]*backend "s3"' "$TF_DIR/main.tf"; then
        echo "❌ Terraform remote state is not enabled."
        echo "   Apply infra/terraform/account-baseline, then uncomment the backend \"s3\" block"
        echo "   in infra/terraform/main.tf and run 'terraform init -migrate-state'."
        echo "   See infra/README.md."
        exit 1
    fi
}

deploy_stage() {
    local stage="$1"
    local tfvars="$TF_DIR/${stage}.tfvars"
    # Untracked settings for this machine (alert_email), if present; see prod.tfvars
    local -a extra_vars=()
    [ -f "$TF_DIR/${stage}.secrets.tfvars" ] && extra_vars=(-var-file="$TF_DIR/${stage}.secrets.tfvars")

    if ! aws configure list-profiles 2>/dev/null | grep -qx "$AWS_PROFILE"; then
        echo "❌ AWS profile '$AWS_PROFILE' not found"
        exit 1
    fi

    require_remote_state
    build_lambda

    if [ "$stage" = "prod" ]; then
        echo ""
        echo "⚠️  WARNING: You are about to deploy to PRODUCTION!"
        read -r -p "Continue? (y/N): " confirm
        if [[ ! "$confirm" =~ ^[Yy]$ ]]; then
            echo "Deployment cancelled."
            exit 0
        fi
    fi

    echo ""
    echo "================================================"
    echo "  Terraform: $stage"
    echo "================================================"
    tf_init "$stage"
    terraform -chdir="$TF_DIR" plan -input=false -var-file="$tfvars" "${extra_vars[@]}" -out=tfplan
    terraform -chdir="$TF_DIR" apply -input=false tfplan
    rm -f "$TF_DIR/tfplan"

    local function_name api_url
    function_name="$(tf_output lambda_function_name)"
    api_url="$(tf_output api_url)"

    echo ""
    echo "================================================"
    echo "  Uploading code: $function_name"
    echo "================================================"
    aws lambda update-function-code \
        --function-name "$function_name" \
        --zip-file "fileb://$ZIP" \
        "${PROFILE_ARGS[@]}" \
        --region "$REGION" \
        --no-cli-pager >/dev/null
    aws lambda wait function-updated \
        --function-name "$function_name" \
        "${PROFILE_ARGS[@]}" \
        --region "$REGION"

    echo ""
    echo "Smoke test: ${api_url}health"
    curl -fsS --retry 3 --retry-delay 5 "${api_url}health"
    echo ""

    # The site and its build use the API through CloudFront (<site>/api), not directly
    deploy_site "$stage" "$(tf_output site_api_url)"

    echo ""
    echo "✅ Deployed to $stage"
    echo "   API:  $(tf_output site_api_url)   (uncached origin: $api_url)"
    echo "   Site: $(tf_output site_url)"
}

# The invalidation above empties the API cache too. Ask for every dataset of every location,
# a few at a time, so the first visitors are not the ones who wait for the data providers
# (and, while the account's Lambda concurrency is low, are not throttled).
warm_api() {
    local site_url="$1"
    echo ""
    echo "Warming the API cache"
    python3 - "$ROOT/data/catalog/curated.json" <<'PY' |
import json, sys
for spot in json.load(open(sys.argv[1]))["spots"]:
    for dataset in ("tides", "astronomy", "weather", "water"):
        print(f"/api/v1/locations/{spot['id']}/{dataset}")
PY
        xargs -P 4 -I{} curl -sS -o /dev/null --retry 3 --retry-delay 2 --retry-all-errors -w "%{http_code} {}\n" "$site_url{}" |
        awk '{ n[$1]++ } END { for (c in n) printf "  %s x %d\n", c, n[c] }'
}

deploy_site() {
    local stage="$1" api_url="$2" bucket distribution site_url site_env=staging
    [ "$stage" = "prod" ] && site_env=production
    local out="$ROOT/apps/web/out"
    bucket="${SITE_BUCKET:-$(tf_output site_bucket)}"
    distribution="${DISTRIBUTION_ID:-$(tf_output cloudfront_distribution_id)}"
    site_url="${SITE_URL:-$(tf_output site_url)}"

    echo ""
    echo "================================================"
    echo "  Building $site_env site against $api_url"
    echo "================================================"
    # Only production builds are indexable, and only they enable analytics.
    # Staging is served with noindex and a disallow-all robots.txt.
    # Visitors call ${api_url}; the build reads the same API through the CloudFront address
    # (PRERENDER_API_URL), which works before the site's domain points at it.
    local app_version
    app_version="$(git -C "$ROOT" rev-parse --short HEAD 2>/dev/null || echo dev)"
    local -a analytics_env=()
    if [ "$site_env" = "production" ]; then
        analytics_env=(
            NEXT_PUBLIC_ANALYTICS_ENABLED=true
            NEXT_PUBLIC_GA_MEASUREMENT_ID=G-VSZQ9B99TT
            NEXT_PUBLIC_POSTHOG_KEY=phc_q3NayU9VziX3dL9S2GMxn869EUc2hA8W2KciR4X6g8kb
            NEXT_PUBLIC_POSTHOG_HOST=https://us.i.posthog.com
        )
    fi
    (
        cd "$ROOT/apps/web"
        env \
            NEXT_PUBLIC_SITE_ENV="$site_env" \
            NEXT_PUBLIC_FORECAST_API_URL="${api_url%/}" \
            NEXT_PUBLIC_APP_VERSION="$app_version" \
            PRERENDER_API_URL="${site_url%/}/api" \
            "${analytics_env[@]}" \
            bun run build
    )

    # Nothing below runs unless the build is fit to replace the live site: every page built,
    # indexing signals correct, and (production) at least FORECAST_GATE_MIN of the indexable
    # pages carry a current dated tide table. A provider outage during the daily rebuild then
    # leaves yesterday's site in place instead of publishing pages without tides.
    echo ""
    echo "Validating the build"
    (cd "$ROOT/apps/web" && NEXT_PUBLIC_SITE_ENV="$site_env" bun run validate-build)

    echo ""
    echo "================================================"
    echo "  Uploading site: s3://$bucket"
    echo "================================================"
    # Hashed build assets never change. Old ones are kept so pages still cached
    # in browsers can load their chunks.
    aws s3 sync "$out/_next/static" "s3://$bucket/_next/static" \
        --cache-control "public, max-age=31536000, immutable" \
        "${PROFILE_ARGS[@]}" --region "$REGION" --only-show-errors
    # Pages and everything else revalidate quickly after a deploy
    aws s3 sync "$out" "s3://$bucket" --delete --exclude "_next/static/*" \
        --cache-control "public, max-age=300" \
        "${PROFILE_ARGS[@]}" --region "$REGION" --only-show-errors
    aws cloudfront create-invalidation --distribution-id "$distribution" --paths "/*" \
        "${PROFILE_ARGS[@]}" --no-cli-pager >/dev/null

    warm_api "$site_url"

    echo ""
    echo "Smoke test: $site_url"
    curl -fsS -o /dev/null --retry 3 --retry-delay 5 "$site_url/"
    curl -fsS -o /dev/null --retry 3 --retry-delay 5 "$site_url/us/virginia/virginia-beach/rudee-inlet/"
    # The API through CloudFront: a dataset answers 200, an unknown path is refused at the edge
    local dataset junk
    dataset="$(curl -sS -o /dev/null -w "%{http_code}" --retry 3 --retry-delay 5 "$site_url/api/v1/locations/rudee-inlet/tides")"
    junk="$(curl -sS -o /dev/null -w "%{http_code}" "$site_url/api/not-an-endpoint")"
    if [ "$dataset" != "200" ] || [ "$junk" != "404" ]; then
        echo "❌ Expected /api/v1/locations/rudee-inlet/tides to return 200 and /api/not-an-endpoint 404; got $dataset and $junk"
        exit 1
    fi
    # Production only: forecasts valid and current, indexing signals correct, as a visitor and
    # a crawler see them. Same check the 30-minute monitor runs.
    if [ "$site_env" = "production" ]; then
        node "$ROOT/scripts/health-check.mjs" "$site_url"
    fi
    local redirect missing
    redirect="$(curl -sS -o /dev/null -w "%{http_code}" "$site_url/about")"
    missing="$(curl -sS -o /dev/null -w "%{http_code}" "$site_url/no-such-page/")"
    if [ "$redirect" != "301" ] || [ "$missing" != "404" ]; then
        echo "❌ Expected /about to redirect (301) and a missing page to return 404; got $redirect and $missing"
        exit 1
    fi
}

case "${1:-}" in
    build)
        build_lambda
        ;;
    staging|prod)
        deploy_stage "$1"
        ;;
    site)
        stage="${2:-}"
        [[ "$stage" =~ ^(staging|prod)$ ]] || usage
        if [ -z "${SITE_BUCKET:-}" ] || [ -z "${DISTRIBUTION_ID:-}" ] || [ -z "${API_URL:-}" ] || [ -z "${SITE_URL:-}" ]; then
            require_remote_state
            tf_init "$stage" >/dev/null
        fi
        deploy_site "$stage" "${API_URL:-$(tf_output site_api_url)}"
        ;;
    *)
        usage
        ;;
esac

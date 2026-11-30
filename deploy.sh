#!/bin/bash

# Deploy Fishing Report to AWS with Terraform: the API (Lambda + API Gateway)
# and the static site (S3 + CloudFront)
#
# Usage:
#   ./deploy.sh build        # Build the Lambda zip only (no AWS calls)
#   ./deploy.sh staging      # Terraform apply, upload Lambda code and site, smoke test
#   ./deploy.sh prod         # Same as staging, with confirmation
#
# Prerequisites for staging/prod:
#   - AWS CLI profile "fishingrpt"
#   - Terraform state backend bootstrapped and enabled (see infra/README.md)

set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
AWS_PROFILE="fishingrpt"
REGION="us-east-1"
TF_DIR="$ROOT/infra/terraform"
ZIP="$ROOT/services/backend/.build/lambda/fishingrpt-api.zip"

usage() {
    sed -n '3,10p' "$0" | sed 's/^# \{0,1\}//'
    exit 1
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
        echo "   Run infra/terraform/backend-bootstrap, then uncomment the backend \"s3\" block"
        echo "   in infra/terraform/main.tf and run 'terraform init -migrate-state'."
        echo "   See infra/README.md."
        exit 1
    fi
}

deploy_stage() {
    local stage="$1"
    local tfvars="$TF_DIR/${stage}.tfvars"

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
    terraform -chdir="$TF_DIR" init -input=false
    terraform -chdir="$TF_DIR" plan -input=false -var-file="$tfvars" -out=tfplan
    terraform -chdir="$TF_DIR" apply -input=false tfplan
    rm -f "$TF_DIR/tfplan"

    local function_name api_url
    function_name="$(terraform -chdir="$TF_DIR" output -raw lambda_function_name)"
    api_url="$(terraform -chdir="$TF_DIR" output -raw api_url)"

    echo ""
    echo "================================================"
    echo "  Uploading code: $function_name"
    echo "================================================"
    aws lambda update-function-code \
        --function-name "$function_name" \
        --zip-file "fileb://$ZIP" \
        --profile "$AWS_PROFILE" \
        --region "$REGION" \
        --no-cli-pager >/dev/null
    aws lambda wait function-updated \
        --function-name "$function_name" \
        --profile "$AWS_PROFILE" \
        --region "$REGION"

    echo ""
    echo "Smoke test: ${api_url}health"
    curl -fsS --retry 3 --retry-delay 5 "${api_url}health"
    echo ""

    deploy_site "$stage" "$api_url"

    echo ""
    echo "✅ Deployed to $stage"
    echo "   API:  $api_url"
    echo "   Site: $(terraform -chdir="$TF_DIR" output -raw site_url)"
}

deploy_site() {
    local stage="$1" api_url="$2" bucket distribution site_url site_env=staging
    [ "$stage" = "prod" ] && site_env=production
    local out="$ROOT/apps/web/out"
    bucket="$(terraform -chdir="$TF_DIR" output -raw site_bucket)"
    distribution="$(terraform -chdir="$TF_DIR" output -raw cloudfront_distribution_id)"
    site_url="$(terraform -chdir="$TF_DIR" output -raw site_url)"

    echo ""
    echo "================================================"
    echo "  Building $site_env site against $api_url"
    echo "================================================"
    # Only production builds are indexable; staging is served with noindex and a disallow-all robots.txt
    (cd "$ROOT/apps/web" && NEXT_PUBLIC_SITE_ENV="$site_env" NEXT_PUBLIC_FORECAST_API_URL="${api_url%/}" bun run build)

    echo ""
    echo "================================================"
    echo "  Uploading site: s3://$bucket"
    echo "================================================"
    # Hashed build assets never change. Old ones are kept so pages still cached
    # in browsers can load their chunks.
    aws s3 sync "$out/_next/static" "s3://$bucket/_next/static" \
        --cache-control "public, max-age=31536000, immutable" \
        --profile "$AWS_PROFILE" --region "$REGION" --only-show-errors
    # Pages and everything else revalidate quickly after a deploy
    aws s3 sync "$out" "s3://$bucket" --delete --exclude "_next/static/*" \
        --cache-control "public, max-age=300" \
        --profile "$AWS_PROFILE" --region "$REGION" --only-show-errors
    aws cloudfront create-invalidation --distribution-id "$distribution" --paths "/*" \
        --profile "$AWS_PROFILE" --no-cli-pager >/dev/null

    echo ""
    echo "Smoke test: $site_url"
    curl -fsS -o /dev/null --retry 3 --retry-delay 5 "$site_url/"
    curl -fsS -o /dev/null --retry 3 --retry-delay 5 "$site_url/us/virginia/virginia-beach/rudee-inlet/"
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
    *)
        usage
        ;;
esac

#!/bin/bash

# Deploy Fishing Report backend to AWS (Lambda + API Gateway) with Terraform
#
# Usage:
#   ./deploy.sh build        # Build the Lambda zip only (no AWS calls)
#   ./deploy.sh staging      # Terraform apply + upload Lambda code + smoke test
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
    sed -n '3,9p' "$0" | sed 's/^# \{0,1\}//'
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
    echo ""
    echo "✅ Deployed to $stage: $api_url"
    echo "   Frontend deployment is not wired yet (site module expects a static export)."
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

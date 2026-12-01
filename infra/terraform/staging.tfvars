# Staging environment configuration

environment = "staging"
aws_region  = "us-east-1"
aws_profile = "khangnguyen"

# 12-digit ID of the shared AWS account (verify: aws sts get-caller-identity --profile khangnguyen)
aws_account_id = "991091355172"

# Domains - leave empty to use CloudFront/API Gateway defaults
# Update these after setting up DNS and ACM certificate
api_domain  = ""
site_domain = "staging.fishingrpt.com"

# SSL Certificate - create in ACM after DNS is configured
# The prod certificate covers fishingrpt.com and *.fishingrpt.com
certificate_arn = "arn:aws:acm:us-east-1:991091355172:certificate/2f21f52b-0823-46db-90d0-aa492982d77f"

# Site deploys from GitHub Actions when the staging branch is pushed
# (.github/workflows/staging-deploy.yml). The role trusts only that branch.
github_repository    = "khang1999/fishingrpt"
github_owner_id      = "38816851"
github_repo_id       = "1477426372"
github_deploy_branch = "staging"

# Lambda configuration
lambda_memory  = 512
lambda_timeout = 30

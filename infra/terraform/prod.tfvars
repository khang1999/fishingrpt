# Production environment configuration

environment = "prod"
aws_region  = "us-east-1"
aws_profile = "khangnguyen"

# 12-digit ID of the shared AWS account (verify: aws sts get-caller-identity --profile khangnguyen)
aws_account_id = "REPLACE_WITH_12_DIGIT_ACCOUNT_ID"

# Domains - configure after DNS setup
api_domain  = "api.fishingrpt.com"
site_domain = "fishingrpt.com"

# SSL Certificate - create in ACM for fishingrpt.com and *.fishingrpt.com
# certificate_arn = "arn:aws:acm:us-east-1:ACCOUNT_ID:certificate/CERT_ID"

# Daily site rebuild from GitHub Actions (.github/workflows/site-rebuild.yml)
github_repository = "khang1999/fishingrpt"

# Lambda configuration
lambda_memory  = 512
lambda_timeout = 30

# Cap concurrent Lambda executions once the account concurrency quota is above 10
# (Service Quotas > AWS Lambda > Concurrent executions); until then leave it unset.
# lambda_reserved_concurrency = 20

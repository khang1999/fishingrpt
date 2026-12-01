# Production environment configuration

environment = "prod"
aws_region  = "us-east-1"
aws_profile = "khangnguyen"

# 12-digit ID of the shared AWS account (verify: aws sts get-caller-identity --profile khangnguyen)
aws_account_id = "991091355172"

# Domain - configure after DNS setup. The API is served from the same domain under /api
# through CloudFront, so it needs no domain of its own (api_domain stays empty).
site_domain = "fishingrpt.com"

# SSL Certificate for fishingrpt.com and *.fishingrpt.com
certificate_arn = "arn:aws:acm:us-east-1:991091355172:certificate/2f21f52b-0823-46db-90d0-aa492982d77f"

# Daily site rebuild from GitHub Actions (.github/workflows/site-rebuild.yml)
github_repository = "khang1999/fishingrpt"
github_owner_id   = "38816851"
github_repo_id    = "1477426372"

# Lambda configuration
lambda_memory  = 512
lambda_timeout = 30

# Cap concurrent Lambda executions once the account concurrency quota is above 10
# (Service Quotas > AWS Lambda > Concurrent executions); until then leave it unset.
# lambda_reserved_concurrency = 20

# Alarms and budget alerts. Set alert_email (it is not committed here) with
#   terraform apply -var-file=prod.tfvars -var alert_email=you@example.com
# or add it to an untracked *.auto.tfvars file. The budget needs the Project cost allocation
# tag activated once in the Billing console.
monthly_budget_usd = 25

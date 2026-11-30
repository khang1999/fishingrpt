# Production environment configuration

environment = "prod"
aws_region  = "us-east-1"
aws_profile = "fishingrpt"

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

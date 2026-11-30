# Production environment configuration

environment = "prod"
aws_region  = "us-east-1"
aws_profile = "fishingrpt"

# Domains - configure after DNS setup
api_domain  = "api.fishingrpt.com"
site_domain = "fishingrpt.com"

# SSL Certificate - create in ACM for fishingrpt.com and *.fishingrpt.com
# certificate_arn = "arn:aws:acm:us-east-1:ACCOUNT_ID:certificate/CERT_ID"

# Lambda configuration
lambda_memory  = 512
lambda_timeout = 30

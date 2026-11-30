# Staging environment configuration

environment = "staging"
aws_region  = "us-east-1"
aws_profile = "fishingrpt"

# Domains - leave empty to use CloudFront/API Gateway defaults
# Update these after setting up DNS and ACM certificate
api_domain  = ""
site_domain = ""

# SSL Certificate - create in ACM after DNS is configured
# certificate_arn = "arn:aws:acm:us-east-1:ACCOUNT_ID:certificate/CERT_ID"

# Lambda configuration
lambda_memory  = 512
lambda_timeout = 30

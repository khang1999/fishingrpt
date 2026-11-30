# Staging environment configuration

environment = "staging"
aws_region  = "us-east-1"
aws_profile = "khangnguyen"

# 12-digit ID of the shared AWS account (verify: aws sts get-caller-identity --profile khangnguyen)
aws_account_id = "REPLACE_WITH_12_DIGIT_ACCOUNT_ID"

# Domains - leave empty to use CloudFront/API Gateway defaults
# Update these after setting up DNS and ACM certificate
api_domain  = ""
site_domain = ""

# SSL Certificate - create in ACM after DNS is configured
# certificate_arn = "arn:aws:acm:us-east-1:ACCOUNT_ID:certificate/CERT_ID"

# Lambda configuration
lambda_memory  = 512
lambda_timeout = 30

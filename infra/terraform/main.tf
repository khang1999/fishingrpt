# Fishing Report Infrastructure
# Terraform configuration for AWS deployment
#
# NOTE: Develop the website locally first before deploying.
# This scaffold is ready for when deployment is needed.

terraform {
  required_version = ">= 1.5.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }

  # State lives in the shared account's state bucket (created by ../account-baseline).
  # The key is set per stage by deploy.sh
  # (-backend-config="key=fishingrpt/<stage>/terraform.tfstate"), so projects and stages
  # never share state.
  backend "s3" {
    bucket         = "khangnguyen-terraform-state-991091355172"
    region         = "us-east-1"
    dynamodb_table = "terraform-locks"
    encrypt        = true
    profile        = "khangnguyen"
  }
}

provider "aws" {
  region  = var.aws_region
  profile = var.aws_profile
  # Several projects share this account, and other profiles on this machine point at
  # other accounts; never apply to the wrong one
  allowed_account_ids = [var.aws_account_id]

  default_tags {
    tags = {
      Project     = "fishingrpt"
      Environment = var.environment
      ManagedBy   = "terraform"
    }
  }
}

# Frontend module - S3 + CloudFront for Next.js static export
module "frontend" {
  source = "./modules/frontend"

  environment     = var.environment
  domain_name     = var.site_domain
  certificate_arn = var.certificate_arn

  # The site serves the API under /api/* through its own CloudFront cache
  api_enabled       = true
  api_origin_domain = module.api.api_origin_domain
}

# API module - Lambda + API Gateway for FastAPI
module "api" {
  source = "./modules/api"

  environment     = var.environment
  domain_name     = var.api_domain
  certificate_arn = var.certificate_arn
  lambda_memory   = var.lambda_memory
  lambda_timeout  = var.lambda_timeout

  lambda_reserved_concurrency = var.lambda_reserved_concurrency
  throttle_rate               = var.api_throttle_rate
  throttle_burst              = var.api_throttle_burst
}

# Alarms, alert topic and budget
module "monitoring" {
  source = "./modules/monitoring"

  environment          = var.environment
  alert_email          = var.alert_email
  monthly_budget_usd   = var.monthly_budget_usd
  lambda_function_name = module.api.lambda_function_name
  lambda_timeout       = var.lambda_timeout
  api_id               = module.api.api_id
  distribution_id      = module.frontend.distribution_id
}

# Role for site deploys from GitHub Actions: the daily rebuild from main (prod) and the
# deploy from the staging branch (staging). Created only where github_repository is set;
# each stage's role trusts only its own branch (github_deploy_branch).
module "site_deploy_role" {
  source = "./modules/site-deploy-role"
  count  = var.github_repository == "" ? 0 : 1

  environment       = var.environment
  github_repository = var.github_repository
  github_owner_id   = var.github_owner_id
  github_repo_id    = var.github_repo_id
  branch            = var.github_deploy_branch
  bucket_name       = module.frontend.bucket_name
  distribution_id   = module.frontend.distribution_id
}

# Outputs
output "site_url" {
  description = "CloudFront distribution URL"
  value       = module.frontend.site_url
}

output "site_bucket" {
  description = "S3 bucket for static site"
  value       = module.frontend.bucket_name
}

output "cloudfront_distribution_id" {
  description = "CloudFront distribution ID"
  value       = module.frontend.distribution_id
}

output "api_url" {
  description = "API Gateway URL, uncached; use site_api_url for the site and load tests"
  value       = module.api.api_url
}

output "site_api_url" {
  description = "The API as the site uses it: same origin, /api, cached by CloudFront"
  value       = "${var.site_domain != "" ? "https://${var.site_domain}" : module.frontend.site_url}/api"
}

output "site_deploy_role_arn" {
  description = "Role ARN for the GitHub Actions site deploy workflow (empty when not created)"
  value       = try(module.site_deploy_role[0].role_arn, "")
}

output "alerts_topic_arn" {
  description = "SNS topic every alarm publishes to"
  value       = module.monitoring.alerts_topic_arn
}

output "lambda_function_name" {
  description = "Lambda function name"
  value       = module.api.lambda_function_name
}

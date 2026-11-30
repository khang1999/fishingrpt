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

  # State stored in S3 with DynamoDB locking
  # Uncomment after running backend-bootstrap. The state key is set per stage by
  # deploy.sh (-backend-config="key=<stage>/terraform.tfstate") so staging and prod
  # never share state.
  # backend "s3" {
  #   bucket         = "fishingrpt-terraform-state"
  #   region         = "us-east-1"
  #   dynamodb_table = "fishingrpt-terraform-locks"
  #   encrypt        = true
  #   profile        = "fishingrpt"
  # }
}

provider "aws" {
  region  = var.aws_region
  profile = var.aws_profile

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

# Role for the scheduled site rebuild in GitHub Actions; created only where
# github_repository is set (prod), since the OIDC provider is one per account
module "site_deploy_role" {
  source = "./modules/site-deploy-role"
  count  = var.github_repository == "" ? 0 : 1

  environment       = var.environment
  github_repository = var.github_repository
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
  description = "API Gateway URL"
  value       = module.api.api_url
}

output "site_deploy_role_arn" {
  description = "Role ARN for the daily site rebuild workflow (empty when not created)"
  value       = try(module.site_deploy_role[0].role_arn, "")
}

output "lambda_function_name" {
  description = "Lambda function name"
  value       = module.api.lambda_function_name
}

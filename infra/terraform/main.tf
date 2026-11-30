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
  # Uncomment after running backend-bootstrap
  # backend "s3" {
  #   bucket         = "fishingrpt-terraform-state"
  #   key            = "terraform.tfstate"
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

output "lambda_function_name" {
  description = "Lambda function name"
  value       = module.api.lambda_function_name
}

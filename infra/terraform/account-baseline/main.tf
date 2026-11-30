# Account baseline for the khangnguyen AWS account, which hosts several projects.
# Apply once, from an administrator profile. It creates only what every project shares:
#
#   - an S3 bucket and DynamoDB lock table for Terraform state, with one key prefix per
#     project (fishingrpt/staging/terraform.tfstate, otherproject/prod/terraform.tfstate)
#   - the GitHub Actions OIDC provider (AWS allows one per account; each project then
#     creates its own deploy role that trusts it)
#   - an optional monthly cost alert
#
# Usage:
#   cd infra/terraform/account-baseline
#   terraform init
#   terraform apply -var aws_account_id=<12-digit id>
#
# Local state is used here on purpose: this is the stack that creates the state bucket.
# Keep the generated terraform.tfstate (it is git-ignored) or re-import after losing it.

terraform {
  required_version = ">= 1.5.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

variable "aws_profile" {
  description = "AWS CLI profile with administrator access to the account"
  type        = string
  default     = "khangnguyen"
}

variable "aws_account_id" {
  description = "12-digit account ID; Terraform refuses to run against any other account"
  type        = string
  validation {
    condition     = can(regex("^[0-9]{12}$", var.aws_account_id))
    error_message = "aws_account_id must be exactly 12 digits."
  }
}

variable "aws_region" {
  type    = string
  default = "us-east-1"
}

variable "budget_email" {
  description = "Email for monthly cost alerts; leave empty to skip the budget"
  type        = string
  default     = ""
}

variable "monthly_budget_usd" {
  description = "Monthly spend across all projects that triggers alerts"
  type        = number
  default     = 25
}

provider "aws" {
  region              = var.aws_region
  profile             = var.aws_profile
  allowed_account_ids = [var.aws_account_id]

  default_tags {
    tags = {
      Project   = "shared"
      ManagedBy = "terraform"
    }
  }
}

# --- Terraform state ------------------------------------------------------------

resource "aws_s3_bucket" "terraform_state" {
  # The account ID keeps the globally unique bucket name unambiguous
  bucket = "khangnguyen-terraform-state-${var.aws_account_id}"

  lifecycle {
    prevent_destroy = true
  }
}

resource "aws_s3_bucket_versioning" "terraform_state" {
  bucket = aws_s3_bucket.terraform_state.id
  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "terraform_state" {
  bucket = aws_s3_bucket.terraform_state.id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_s3_bucket_public_access_block" "terraform_state" {
  bucket = aws_s3_bucket.terraform_state.id

  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

# Old state versions are kept for a year, then removed
resource "aws_s3_bucket_lifecycle_configuration" "terraform_state" {
  bucket = aws_s3_bucket.terraform_state.id

  rule {
    id     = "expire-old-state-versions"
    status = "Enabled"
    filter {}
    noncurrent_version_expiration {
      noncurrent_days = 365
    }
  }
}

resource "aws_dynamodb_table" "terraform_locks" {
  name         = "terraform-locks"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "LockID"

  attribute {
    name = "LockID"
    type = "S"
  }
}

# --- GitHub Actions OIDC ----------------------------------------------------------

resource "aws_iam_openid_connect_provider" "github" {
  url            = "https://token.actions.githubusercontent.com"
  client_id_list = ["sts.amazonaws.com"]
  # AWS validates GitHub's certificate chain itself; the thumbprint is required but unused
  thumbprint_list = ["6938fd4d98bab03faadb97b34396831e3780aea1"]
}

# --- Cost alert ---------------------------------------------------------------------

resource "aws_budgets_budget" "monthly" {
  count        = var.budget_email == "" ? 0 : 1
  name         = "monthly-total"
  budget_type  = "COST"
  limit_amount = tostring(var.monthly_budget_usd)
  limit_unit   = "USD"
  time_unit    = "MONTHLY"

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 80
    threshold_type             = "PERCENTAGE"
    notification_type          = "ACTUAL"
    subscriber_email_addresses = [var.budget_email]
  }

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 100
    threshold_type             = "PERCENTAGE"
    notification_type          = "FORECASTED"
    subscriber_email_addresses = [var.budget_email]
  }
}

output "state_bucket_name" {
  description = "Bucket for every project's Terraform state"
  value       = aws_s3_bucket.terraform_state.id
}

output "lock_table_name" {
  description = "DynamoDB table for state locking"
  value       = aws_dynamodb_table.terraform_locks.name
}

output "github_oidc_provider_arn" {
  description = "Provider that project deploy roles trust"
  value       = aws_iam_openid_connect_provider.github.arn
}

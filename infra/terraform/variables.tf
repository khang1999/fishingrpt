# Fishing Report Terraform Variables

variable "aws_region" {
  description = "AWS region for deployment"
  type        = string
  default     = "us-east-1"
}

variable "aws_profile" {
  description = "AWS CLI profile to use; set per stage in the tfvars file"
  type        = string
  default     = "khangnguyen"
}

variable "aws_account_id" {
  description = "12-digit ID of the shared AWS account; Terraform refuses to run against any other account"
  type        = string
  validation {
    condition     = can(regex("^[0-9]{12}$", var.aws_account_id))
    error_message = "aws_account_id must be exactly 12 digits."
  }
}

variable "environment" {
  description = "Deployment environment (staging, prod)"
  type        = string
  validation {
    condition     = contains(["staging", "prod"], var.environment)
    error_message = "Environment must be 'staging' or 'prod'."
  }
}

variable "certificate_arn" {
  description = "ACM certificate ARN for custom domains (fishingrpt.com)"
  type        = string
  default     = ""
}

variable "api_domain" {
  description = "Custom domain for API Gateway. Leave empty: the site serves the API under /api through CloudFront"
  type        = string
  default     = ""
}

variable "site_domain" {
  description = "Custom domain for CloudFront site (e.g., fishingrpt.com)"
  type        = string
  default     = ""
}

variable "github_owner_id" {
  description = "Numeric GitHub ID of the repository owner (needed with github_repository)"
  type        = string
  default     = ""
}

variable "github_repo_id" {
  description = "Numeric GitHub ID of the repository (needed with github_repository)"
  type        = string
  default     = ""
}

variable "github_repository" {
  description = "GitHub repository (owner/name) allowed to run the daily site rebuild; empty to skip the role. Needs the account baseline's OIDC provider."
  type        = string
  default     = ""
}

variable "github_deploy_branch" {
  description = "Branch whose GitHub Actions workflows may assume the site deploy role (main for prod, staging for staging)"
  type        = string
  default     = "main"
}

variable "lambda_memory" {
  description = "Lambda function memory in MB"
  type        = number
  default     = 512
}

variable "lambda_timeout" {
  description = "Lambda function timeout in seconds"
  type        = number
  default     = 30
}

variable "lambda_reserved_concurrency" {
  description = "Reserved concurrent executions for the API Lambda; -1 for unreserved. AWS requires 10 unreserved per account, so new accounts (limit 10) must stay at -1 until the quota is raised."
  type        = number
  default     = -1
}

variable "api_throttle_rate" {
  description = "Steady-state API requests per second"
  type        = number
  default     = 50
}

variable "api_throttle_burst" {
  description = "API request burst capacity"
  type        = number
  default     = 100
}

variable "alert_email" {
  description = "Where CloudWatch alarms and budget alerts are sent. Empty creates the alarms with no subscriber."
  type        = string
  default     = ""
}

variable "monthly_budget_usd" {
  description = "Monthly cost budget for this project's tagged resources, with alerts at 50% (forecast), 80% and 100%; 0 disables it"
  type        = number
  default     = 0
}

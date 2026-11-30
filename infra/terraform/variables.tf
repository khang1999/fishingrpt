# Fishing Report Terraform Variables

variable "aws_region" {
  description = "AWS region for deployment"
  type        = string
  default     = "us-east-1"
}

variable "aws_profile" {
  description = "AWS CLI profile to use"
  type        = string
  default     = "fishingrpt"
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
  description = "Custom domain for API Gateway (e.g., api.fishingrpt.com)"
  type        = string
  default     = ""
}

variable "site_domain" {
  description = "Custom domain for CloudFront site (e.g., fishingrpt.com)"
  type        = string
  default     = ""
}

variable "github_repository" {
  description = "GitHub repository (owner/name) allowed to run the daily site rebuild; empty to skip the role"
  type        = string
  default     = ""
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

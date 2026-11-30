variable "environment" {
  description = "Deployment environment"
  type        = string
}

variable "github_repository" {
  description = "GitHub repository allowed to assume the role, as owner/name"
  type        = string
}

variable "branch" {
  description = "Branch whose workflows may assume the role"
  type        = string
  default     = "main"
}

variable "bucket_name" {
  description = "Static site S3 bucket"
  type        = string
}

variable "distribution_id" {
  description = "Static site CloudFront distribution ID"
  type        = string
}

variable "environment" {
  description = "Deployment environment"
  type        = string
}

variable "domain_name" {
  description = "Custom domain for the site"
  type        = string
  default     = ""
}

variable "certificate_arn" {
  description = "ACM certificate ARN for custom domain"
  type        = string
  default     = ""
}

variable "api_enabled" {
  description = "Serve the API under /api/*. A plain flag because api_origin_domain is not known until the API exists, and resource counts must be"
  type        = bool
  default     = false
}

variable "api_origin_domain" {
  description = "Domain of the API (API Gateway) to serve under /api/*; used when api_enabled is true"
  type        = string
  default     = ""
}

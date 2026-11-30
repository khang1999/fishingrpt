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

variable "api_origin_domain" {
  description = "Domain of the API (API Gateway) to serve under /api/*; empty leaves the site without an API behavior"
  type        = string
  default     = ""
}

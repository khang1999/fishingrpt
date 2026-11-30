variable "environment" {
  description = "Deployment environment"
  type        = string
}

variable "domain_name" {
  description = "Custom domain for API"
  type        = string
  default     = ""
}

variable "certificate_arn" {
  description = "ACM certificate ARN for custom domain"
  type        = string
  default     = ""
}

variable "lambda_memory" {
  description = "Lambda memory in MB"
  type        = number
  default     = 512
}

variable "lambda_timeout" {
  description = "Lambda timeout in seconds"
  type        = number
  default     = 30
}

variable "lambda_reserved_concurrency" {
  description = "Reserved concurrent executions for the API Lambda; -1 for unreserved"
  type        = number
  default     = -1
}

variable "throttle_rate" {
  description = "Steady-state API requests per second across all clients"
  type        = number
  default     = 50
}

variable "throttle_burst" {
  description = "API request burst capacity"
  type        = number
  default     = 100
}

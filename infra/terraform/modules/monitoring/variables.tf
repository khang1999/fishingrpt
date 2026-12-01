variable "environment" {
  description = "Deployment environment"
  type        = string
}

variable "alert_email" {
  description = "Where alarms and budget alerts are sent. Empty creates the alarms with no one to tell, so set it."
  type        = string
  default     = ""
}

variable "lambda_function_name" {
  description = "API Lambda function name"
  type        = string
}

variable "lambda_timeout" {
  description = "API Lambda timeout in seconds, for the duration alarm"
  type        = number
}

variable "api_id" {
  description = "API Gateway HTTP API ID"
  type        = string
}

variable "distribution_id" {
  description = "CloudFront distribution ID"
  type        = string
}

variable "monthly_budget_usd" {
  description = "Monthly cost budget for this project's tagged resources; 0 disables it"
  type        = number
  default     = 0
}

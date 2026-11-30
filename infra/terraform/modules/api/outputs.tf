output "api_url" {
  description = "API Gateway URL"
  value       = aws_apigatewayv2_stage.default.invoke_url
}

output "api_origin_domain" {
  description = "API Gateway domain, for use as a CloudFront origin"
  value       = replace(aws_apigatewayv2_api.main.api_endpoint, "https://", "")
}

output "api_id" {
  description = "API Gateway ID"
  value       = aws_apigatewayv2_api.main.id
}

output "lambda_function_name" {
  description = "Lambda function name"
  value       = aws_lambda_function.api.function_name
}

output "lambda_function_arn" {
  description = "Lambda function ARN"
  value       = aws_lambda_function.api.arn
}

output "lambda_code_bucket" {
  description = "S3 bucket for Lambda code"
  value       = aws_s3_bucket.lambda_code.id
}

output "data_bucket" {
  description = "S3 bucket for data/cache"
  value       = aws_s3_bucket.data.id
}

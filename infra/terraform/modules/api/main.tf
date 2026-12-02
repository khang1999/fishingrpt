# API Module - Lambda + API Gateway for FastAPI
# Hosts the Python FastAPI backend using Mangum adapter

locals {
  api_name    = "fishingrpt-${var.environment}-api"
  lambda_name = "fishingrpt-${var.environment}-api"
}

# =====================================================
# S3 BUCKET FOR LAMBDA CODE
# =====================================================

resource "aws_s3_bucket" "lambda_code" {
  bucket = "fishingrpt-${var.environment}-lambda-code"

  tags = {
    Name        = "fishingrpt-${var.environment}-lambda-code"
    Environment = var.environment
  }
}

resource "aws_s3_bucket_versioning" "lambda_code" {
  bucket = aws_s3_bucket.lambda_code.id
  versioning_configuration {
    status = "Enabled"
  }
}

# =====================================================
# S3 BUCKET FOR DATA/CACHE
# =====================================================

resource "aws_s3_bucket" "data" {
  bucket = "fishingrpt-${var.environment}-data"

  tags = {
    Name        = "fishingrpt-${var.environment}-data"
    Environment = var.environment
  }
}

resource "aws_s3_bucket_public_access_block" "data" {
  bucket = aws_s3_bucket.data.id

  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

# Provider responses are cached under cache/<provider>/..., one object per station per day for
# tides, so without expiry the object count only grows. The API serves stale data for at most a
# day past expiry, so nothing older than three days is ever read. The NWS grid lookup is kept
# for weeks on purpose (a place's grid does not change) and expires much later.
resource "aws_s3_bucket_lifecycle_configuration" "data" {
  bucket = aws_s3_bucket.data.id

  dynamic "rule" {
    for_each = {
      "noaa"         = { prefix = "cache/noaa/", days = 3 }
      "ndbc"         = { prefix = "cache/ndbc/", days = 3 }
      "nws-forecast" = { prefix = "cache/nws/forecast/", days = 3 }
      "nws-point"    = { prefix = "cache/nws/point/", days = 120 }
      # A station's recent reports are always replaced by the next fetch; its place in the list of
      # stations near a forecast grid point, like the grid lookup, only changes over years
      "nws-observations" = { prefix = "cache/nws/observations/", days = 3 }
      "nws-stations"     = { prefix = "cache/nws/stations/", days = 120 }
    }
    content {
      id     = "expire-${rule.key}"
      status = "Enabled"
      filter {
        prefix = rule.value.prefix
      }
      expiration {
        days = rule.value.days
      }
    }
  }

  rule {
    id     = "abort-incomplete-uploads"
    status = "Enabled"
    filter {}
    abort_incomplete_multipart_upload {
      days_after_initiation = 1
    }
  }
}

# Every deploy uploads a new zip into a versioned bucket; keep the last few for rollback
resource "aws_s3_bucket_lifecycle_configuration" "lambda_code" {
  bucket = aws_s3_bucket.lambda_code.id

  rule {
    id     = "expire-old-versions"
    status = "Enabled"
    filter {}
    noncurrent_version_expiration {
      noncurrent_days           = 30
      newer_noncurrent_versions = 5
    }
  }

  depends_on = [aws_s3_bucket_versioning.lambda_code]
}

# =====================================================
# IAM ROLE FOR LAMBDA
# =====================================================

resource "aws_iam_role" "lambda_execution" {
  name = "${local.api_name}-lambda-role"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Action = "sts:AssumeRole"
        Effect = "Allow"
        Principal = {
          Service = "lambda.amazonaws.com"
        }
      }
    ]
  })
}

resource "aws_iam_role_policy_attachment" "lambda_basic" {
  role       = aws_iam_role.lambda_execution.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole"
}

resource "aws_iam_role_policy" "lambda_s3" {
  name = "${local.api_name}-s3-policy"
  role = aws_iam_role.lambda_execution.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect = "Allow"
        Action = [
          "s3:GetObject",
          "s3:PutObject",
          "s3:DeleteObject",
          "s3:ListBucket"
        ]
        Resource = [
          aws_s3_bucket.data.arn,
          "${aws_s3_bucket.data.arn}/*"
        ]
      }
    ]
  })
}

# =====================================================
# LAMBDA FUNCTION
# =====================================================

# Placeholder zip for initial deployment
data "archive_file" "lambda_placeholder" {
  type        = "zip"
  output_path = "${path.module}/placeholder.zip"

  source {
    content  = "def handler(event, context): return {'statusCode': 503, 'body': 'Not deployed yet'}"
    filename = "handler.py"
  }
}

resource "aws_lambda_function" "api" {
  function_name = local.lambda_name
  role          = aws_iam_role.lambda_execution.arn
  handler       = "fishingrpt.handlers.lambda_handler.handler"
  runtime       = "python3.12"
  memory_size   = var.lambda_memory
  timeout       = var.lambda_timeout
  # Caps cost and provider load if a crawler or bot floods the API; -1 leaves it unreserved
  reserved_concurrent_executions = var.lambda_reserved_concurrency

  # Use placeholder initially, deploy script updates the actual code
  filename         = data.archive_file.lambda_placeholder.output_path
  source_code_hash = data.archive_file.lambda_placeholder.output_base64sha256

  environment {
    variables = {
      FISHINGRPT_ENVIRONMENT   = var.environment == "prod" ? "production" : var.environment
      FISHINGRPT_CACHE_BACKEND = "s3"
      FISHINGRPT_S3_BUCKET     = aws_s3_bucket.data.id
      FISHINGRPT_S3_PREFIX     = "cache"
      FISHINGRPT_EMIT_METRICS  = "true"
    }
  }

  tags = {
    Name        = local.lambda_name
    Environment = var.environment
  }

  lifecycle {
    ignore_changes = [filename, source_code_hash]
  }
}

# =====================================================
# API GATEWAY V2 (HTTP API)
# =====================================================

resource "aws_apigatewayv2_api" "main" {
  name          = local.api_name
  protocol_type = "HTTP"

  cors_configuration {
    allow_origins = ["*"]
    allow_methods = ["GET", "OPTIONS"]
    allow_headers = ["accept"]
    max_age       = 86400
  }

  tags = {
    Name        = local.api_name
    Environment = var.environment
  }
}

resource "aws_apigatewayv2_stage" "default" {
  api_id      = aws_apigatewayv2_api.main.id
  name        = "$default"
  auto_deploy = true

  # Account-wide request limit for the API. Each report page makes four requests,
  # and repeat requests are absorbed by the S3 dataset cache and Cache-Control.
  default_route_settings {
    throttling_burst_limit = var.throttle_burst
    throttling_rate_limit  = var.throttle_rate
  }
}

# Integration with Lambda
resource "aws_apigatewayv2_integration" "lambda" {
  api_id             = aws_apigatewayv2_api.main.id
  integration_type   = "AWS_PROXY"
  integration_uri    = aws_lambda_function.api.invoke_arn
  integration_method = "POST"
}

# Catch-all route - FastAPI handles routing
resource "aws_apigatewayv2_route" "default" {
  api_id    = aws_apigatewayv2_api.main.id
  route_key = "$default"
  target    = "integrations/${aws_apigatewayv2_integration.lambda.id}"
}

# Lambda permission for API Gateway
resource "aws_lambda_permission" "api" {
  statement_id  = "AllowAPIGateway"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.api.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.main.execution_arn}/*/*"
}

# Custom domain (if provided)
resource "aws_apigatewayv2_domain_name" "api" {
  count       = var.domain_name != "" ? 1 : 0
  domain_name = var.domain_name

  domain_name_configuration {
    certificate_arn = var.certificate_arn
    endpoint_type   = "REGIONAL"
    security_policy = "TLS_1_2"
  }

  tags = {
    Name        = var.domain_name
    Environment = var.environment
  }
}

resource "aws_apigatewayv2_api_mapping" "api" {
  count       = var.domain_name != "" ? 1 : 0
  api_id      = aws_apigatewayv2_api.main.id
  domain_name = aws_apigatewayv2_domain_name.api[0].id
  stage       = aws_apigatewayv2_stage.default.id
}

# =====================================================
# CLOUDWATCH LOG GROUP
# =====================================================

resource "aws_cloudwatch_log_group" "api" {
  name              = "/aws/lambda/${aws_lambda_function.api.function_name}"
  retention_in_days = 14
}

# Alarms for what can go wrong that a visitor cannot report: the API failing, a data provider
# degrading, data going stale, or the bill moving. Every alarm publishes to one SNS topic.
#
# The custom metrics (namespace FishingReport) are written by the API as CloudWatch Embedded
# Metric Format log lines (services/backend/src/fishingrpt/metrics.py), so they cost nothing
# beyond the alarms. Ten standard alarms per account are in the free tier; this module makes
# nine per stage.
#
# Missing data is "not breaching" throughout: a quiet site is not an outage. The scheduled
# production health check (.github/workflows/prod-health.yml) is what notices an API that
# answers nothing at all.

locals {
  name = "fishingrpt-${var.environment}"
}

resource "aws_sns_topic" "alerts" {
  name = "${local.name}-alerts"
}

resource "aws_sns_topic_subscription" "email" {
  count     = var.alert_email == "" ? 0 : 1
  topic_arn = aws_sns_topic.alerts.arn
  protocol  = "email"
  endpoint  = var.alert_email
}

# =====================================================
# API: LAMBDA AND API GATEWAY
# =====================================================

resource "aws_cloudwatch_metric_alarm" "lambda_errors" {
  alarm_name          = "${local.name}-lambda-errors"
  alarm_description   = "The API function raised unhandled errors (not provider failures, which return 502 by design)."
  namespace           = "AWS/Lambda"
  metric_name         = "Errors"
  dimensions          = { FunctionName = var.lambda_function_name }
  statistic           = "Sum"
  period              = 300
  evaluation_periods  = 1
  threshold           = 5
  comparison_operator = "GreaterThanOrEqualToThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.alerts.arn]
  ok_actions          = [aws_sns_topic.alerts.arn]
}

resource "aws_cloudwatch_metric_alarm" "lambda_throttles" {
  alarm_name          = "${local.name}-lambda-throttles"
  alarm_description   = "Requests were rejected for lack of Lambda concurrency: a traffic spike or crawler, or the account quota."
  namespace           = "AWS/Lambda"
  metric_name         = "Throttles"
  dimensions          = { FunctionName = var.lambda_function_name }
  statistic           = "Sum"
  period              = 300
  evaluation_periods  = 2
  threshold           = 10
  comparison_operator = "GreaterThanOrEqualToThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.alerts.arn]
  ok_actions          = [aws_sns_topic.alerts.arn]
}

resource "aws_cloudwatch_metric_alarm" "lambda_duration" {
  alarm_name          = "${local.name}-lambda-duration"
  alarm_description   = "The slowest 5% of API calls are close to the timeout; a provider is slow and refreshes are being cut off."
  namespace           = "AWS/Lambda"
  metric_name         = "Duration"
  dimensions          = { FunctionName = var.lambda_function_name }
  extended_statistic  = "p95"
  period              = 300
  evaluation_periods  = 3
  threshold           = var.lambda_timeout * 1000 * 0.7
  comparison_operator = "GreaterThanThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.alerts.arn]
  ok_actions          = [aws_sns_topic.alerts.arn]
}

resource "aws_cloudwatch_metric_alarm" "api_5xx" {
  alarm_name          = "${local.name}-api-5xx"
  alarm_description   = "API Gateway returned 5xx responses. Includes the 502s the API sends when a provider is down and nothing is cached."
  namespace           = "AWS/ApiGateway"
  metric_name         = "5xx"
  dimensions          = { ApiId = var.api_id }
  statistic           = "Sum"
  period              = 300
  evaluation_periods  = 2
  threshold           = 20
  comparison_operator = "GreaterThanOrEqualToThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.alerts.arn]
  ok_actions          = [aws_sns_topic.alerts.arn]
}

resource "aws_cloudwatch_metric_alarm" "cloudfront_5xx" {
  alarm_name          = "${local.name}-cloudfront-5xx-rate"
  alarm_description   = "More than 5% of responses visitors received were 5xx."
  namespace           = "AWS/CloudFront"
  metric_name         = "5xxErrorRate"
  dimensions          = { DistributionId = var.distribution_id, Region = "Global" }
  statistic           = "Average"
  period              = 300
  evaluation_periods  = 3
  threshold           = 5
  comparison_operator = "GreaterThanThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.alerts.arn]
  ok_actions          = [aws_sns_topic.alerts.arn]
}

# =====================================================
# DATA: VALIDITY AND FRESHNESS (custom metrics)
# =====================================================

resource "aws_cloudwatch_metric_alarm" "dataset_failed" {
  alarm_name          = "${local.name}-dataset-failed"
  alarm_description   = "Visitors got an error instead of data: a provider is down and the request had no cached copy to fall back on."
  namespace           = "FishingReport"
  metric_name         = "DatasetFailed"
  statistic           = "Sum"
  period              = 300
  evaluation_periods  = 3
  threshold           = 10
  comparison_operator = "GreaterThanOrEqualToThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.alerts.arn]
  ok_actions          = [aws_sns_topic.alerts.arn]
}

resource "aws_cloudwatch_metric_alarm" "stale_served" {
  alarm_name          = "${local.name}-stale-served"
  alarm_description   = "Cached data is being served past its expiry because a provider will not refresh it. Reports still work but are aging."
  namespace           = "FishingReport"
  metric_name         = "StaleServed"
  statistic           = "Sum"
  period              = 900
  evaluation_periods  = 2
  threshold           = 50
  comparison_operator = "GreaterThanOrEqualToThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.alerts.arn]
  ok_actions          = [aws_sns_topic.alerts.arn]
}

resource "aws_cloudwatch_metric_alarm" "dataset_invalid" {
  alarm_name          = "${local.name}-dataset-invalid"
  alarm_description   = "A provider answered successfully but with unusable data (no tide predictions, no hourly weather). HTTP monitoring cannot see this."
  namespace           = "FishingReport"
  metric_name         = "DatasetInvalid"
  statistic           = "Sum"
  period              = 900
  evaluation_periods  = 1
  threshold           = 5
  comparison_operator = "GreaterThanOrEqualToThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.alerts.arn]
  ok_actions          = [aws_sns_topic.alerts.arn]
}

# Weather is refreshed hourly. Data older than six hours reaching a visitor means refreshes
# have been failing for hours, whatever the HTTP status says.
resource "aws_cloudwatch_metric_alarm" "weather_age" {
  alarm_name          = "${local.name}-weather-data-age"
  alarm_description   = "Weather forecasts served to visitors are more than 6 hours old."
  namespace           = "FishingReport"
  metric_name         = "DataAgeSeconds"
  dimensions          = { Dataset = "weather" }
  statistic           = "Maximum"
  period              = 900
  evaluation_periods  = 2
  threshold           = 6 * 3600
  comparison_operator = "GreaterThanThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.alerts.arn]
  ok_actions          = [aws_sns_topic.alerts.arn]
}

# Tide predictions are refetched daily (and when the local day changes), so an age over 36
# hours means that stopped.
resource "aws_cloudwatch_metric_alarm" "tides_age" {
  alarm_name          = "${local.name}-tides-data-age"
  alarm_description   = "Tide predictions served to visitors were fetched more than 36 hours ago."
  namespace           = "FishingReport"
  metric_name         = "DataAgeSeconds"
  dimensions          = { Dataset = "tides" }
  statistic           = "Maximum"
  period              = 900
  evaluation_periods  = 2
  threshold           = 36 * 3600
  comparison_operator = "GreaterThanThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.alerts.arn]
  ok_actions          = [aws_sns_topic.alerts.arn]
}

# =====================================================
# COST
# =====================================================

# Scoped to resources tagged Project=fishingrpt (every resource is, via the provider's default
# tags). The tag must be activated once as a cost allocation tag (Billing > Cost allocation
# tags) or this budget sees no spend; the account-wide budget in account-baseline does not
# depend on tags.
resource "aws_budgets_budget" "monthly" {
  count        = var.alert_email != "" && var.monthly_budget_usd > 0 ? 1 : 0
  name         = "${local.name}-monthly"
  budget_type  = "COST"
  limit_amount = tostring(var.monthly_budget_usd)
  limit_unit   = "USD"
  time_unit    = "MONTHLY"

  cost_filter {
    name   = "TagKeyValue"
    values = ["user:Project$fishingrpt"]
  }

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 50
    threshold_type             = "PERCENTAGE"
    notification_type          = "FORECASTED"
    subscriber_email_addresses = [var.alert_email]
  }

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 80
    threshold_type             = "PERCENTAGE"
    notification_type          = "ACTUAL"
    subscriber_email_addresses = [var.alert_email]
  }

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 100
    threshold_type             = "PERCENTAGE"
    notification_type          = "ACTUAL"
    subscriber_email_addresses = [var.alert_email]
  }
}

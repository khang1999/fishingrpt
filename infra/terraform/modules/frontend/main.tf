# Frontend Module - S3 + CloudFront for Static Site
# Hosts the Next.js static export

locals {
  site_name = "fishingrpt-${var.environment}-site"
}

# =====================================================
# S3 BUCKET FOR STATIC SITE
# =====================================================

resource "aws_s3_bucket" "site" {
  bucket = local.site_name

  tags = {
    Name        = local.site_name
    Environment = var.environment
  }
}

resource "aws_s3_bucket_public_access_block" "site" {
  bucket = aws_s3_bucket.site.id

  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

# =====================================================
# CLOUDFRONT ORIGIN ACCESS CONTROL
# =====================================================

resource "aws_cloudfront_origin_access_control" "site" {
  name                              = local.site_name
  description                       = "OAC for ${local.site_name}"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

# =====================================================
# S3 BUCKET POLICY FOR CLOUDFRONT
# =====================================================

resource "aws_s3_bucket_policy" "site" {
  bucket = aws_s3_bucket.site.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid    = "AllowCloudFrontServicePrincipal"
        Effect = "Allow"
        Principal = {
          Service = "cloudfront.amazonaws.com"
        }
        Action   = "s3:GetObject"
        Resource = "${aws_s3_bucket.site.arn}/*"
        Condition = {
          StringEquals = {
            "AWS:SourceArn" = aws_cloudfront_distribution.site.arn
          }
        }
      }
    ]
  })
}

# =====================================================
# CLOUDFRONT FUNCTION: DIRECTORY INDEX AND TRAILING SLASH
# =====================================================

resource "aws_cloudfront_function" "viewer_request" {
  name    = "${local.site_name}-viewer-request"
  runtime = "cloudfront-js-2.0"
  comment = "Serve /path/ from path/index.html and redirect /path to /path/"
  publish = true
  code    = file("${path.module}/viewer-request.js")
}

# =====================================================
# API BEHAVIOR: /api/* CACHED IN FRONT OF THE API
# =====================================================
# Same-origin API requests that CloudFront answers from its cache, so a popular
# location costs one Lambda invocation and one set of provider calls per cache
# lifetime, not one per visitor. Concurrent misses for the same URL at an edge are
# collapsed into a single origin request.

locals {
  api_enabled = var.api_origin_domain != ""
  api_origin  = "api-gateway"
}

resource "aws_cloudfront_function" "api_viewer_request" {
  count   = local.api_enabled ? 1 : 0
  name    = "${local.site_name}-api-viewer-request"
  runtime = "cloudfront-js-2.0"
  comment = "Map /api/v1/locations/... to the API and answer any other path at the edge"
  publish = true
  code    = file("${path.module}/api-viewer-request.js")
}

# The response depends only on the path (location and dataset): query strings, cookies
# and headers are neither forwarded nor part of the cache key, so they cannot create
# extra cache entries or bypass the cache. The API sets Cache-Control from each
# dataset's expiry; min_ttl keeps even an expiring response for 30 seconds so a burst
# at the expiry moment is served from cache.
resource "aws_cloudfront_cache_policy" "api" {
  count       = local.api_enabled ? 1 : 0
  name        = "${local.site_name}-api"
  comment     = "Cache API responses by path, honoring Cache-Control from the API"
  min_ttl     = 30
  default_ttl = 60
  max_ttl     = 3600

  parameters_in_cache_key_and_forwarded_to_origin {
    enable_accept_encoding_gzip   = true
    enable_accept_encoding_brotli = true

    cookies_config {
      cookie_behavior = "none"
    }
    headers_config {
      header_behavior = "none"
    }
    query_strings_config {
      query_string_behavior = "none"
    }
  }
}

# Adds Access-Control-Allow-Origin: *, as the API itself does when called directly
data "aws_cloudfront_response_headers_policy" "simple_cors" {
  name = "Managed-SimpleCORS"
}

# =====================================================
# CLOUDFRONT DISTRIBUTION
# =====================================================

resource "aws_cloudfront_distribution" "site" {
  enabled             = true
  is_ipv6_enabled     = true
  default_root_object = "index.html"
  price_class         = "PriceClass_100"
  comment             = "Fishing Report ${var.environment} site"

  # Custom domain (if provided)
  aliases = var.domain_name != "" ? [var.domain_name] : []

  origin {
    domain_name              = aws_s3_bucket.site.bucket_regional_domain_name
    origin_id                = "S3-${aws_s3_bucket.site.id}"
    origin_access_control_id = aws_cloudfront_origin_access_control.site.id
  }

  dynamic "origin" {
    for_each = local.api_enabled ? [1] : []
    content {
      domain_name = var.api_origin_domain
      origin_id   = local.api_origin

      custom_origin_config {
        http_port              = 80
        https_port             = 443
        origin_protocol_policy = "https-only"
        origin_ssl_protocols   = ["TLSv1.2"]
        origin_read_timeout    = 30
      }
    }
  }

  dynamic "ordered_cache_behavior" {
    for_each = local.api_enabled ? [1] : []
    content {
      path_pattern               = "/api/*"
      target_origin_id           = local.api_origin
      viewer_protocol_policy     = "redirect-to-https"
      allowed_methods            = ["GET", "HEAD", "OPTIONS"]
      cached_methods             = ["GET", "HEAD"]
      compress                   = true
      cache_policy_id            = aws_cloudfront_cache_policy.api[0].id
      response_headers_policy_id = data.aws_cloudfront_response_headers_policy.simple_cors.id

      function_association {
        event_type   = "viewer-request"
        function_arn = aws_cloudfront_function.api_viewer_request[0].arn
      }
    }
  }

  default_cache_behavior {
    target_origin_id       = "S3-${aws_s3_bucket.site.id}"
    viewer_protocol_policy = "redirect-to-https"
    allowed_methods        = ["GET", "HEAD", "OPTIONS"]
    cached_methods         = ["GET", "HEAD"]
    compress               = true

    forwarded_values {
      query_string = false
      cookies {
        forward = "none"
      }
    }

    # Uploads set Cache-Control per file type (see deploy.sh)
    min_ttl     = 0
    default_ttl = 86400
    max_ttl     = 31536000

    function_association {
      event_type   = "viewer-request"
      function_arn = aws_cloudfront_function.viewer_request.arn
    }
  }

  # Every page is prerendered, so a missing object is a real 404. S3 behind OAC
  # answers 403 for missing keys because CloudFront cannot list the bucket.
  custom_error_response {
    error_code            = 403
    response_code         = 404
    response_page_path    = "/404.html"
    error_caching_min_ttl = 300
  }

  custom_error_response {
    error_code            = 404
    response_code         = 404
    response_page_path    = "/404.html"
    error_caching_min_ttl = 300
  }

  # CloudFront keeps an origin error for 10 seconds by default, so one throttled request
  # would be served to everyone, and to every retry, for that long. One second lets the
  # browser's retry reach a recovered origin while still absorbing a flood.
  custom_error_response {
    error_code            = 502
    error_caching_min_ttl = 1
  }

  custom_error_response {
    error_code            = 503
    error_caching_min_ttl = 1
  }

  custom_error_response {
    error_code            = 504
    error_caching_min_ttl = 1
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  viewer_certificate {
    # Use ACM certificate if custom domain provided
    acm_certificate_arn            = var.domain_name != "" ? var.certificate_arn : null
    ssl_support_method             = var.domain_name != "" ? "sni-only" : null
    minimum_protocol_version       = var.domain_name != "" ? "TLSv1.2_2021" : null
    cloudfront_default_certificate = var.domain_name == ""
  }

  tags = {
    Name        = local.site_name
    Environment = var.environment
  }
}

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

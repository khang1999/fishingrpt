import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Static export: deployed to S3 behind CloudFront (infra/terraform/modules/frontend)
  output: "export",
  // Emit /path/index.html so S3 object keys map cleanly to URLs
  trailingSlash: true,
  images: { unoptimized: true },
};

export default nextConfig;

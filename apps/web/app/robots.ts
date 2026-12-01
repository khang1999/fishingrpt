import type { MetadataRoute } from "next";

import { absoluteUrl, isIndexableBuild } from "@/lib/site";

export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  if (!isIndexableBuild()) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/place/"] },
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}

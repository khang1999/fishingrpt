import type { MetadataRoute } from "next";

import { absoluteUrl, isIndexableBuild } from "@/lib/site";

export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  if (!isIndexableBuild()) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    // /place/ is deliberately not disallowed: crawlers must be able to fetch it to see its noindex
    rules: { userAgent: "*", allow: "/", disallow: ["/api/"] },
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}

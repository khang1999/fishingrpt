import { isDemonstrationData } from "@/lib/api";

export const SITE_URL = "https://fishingrpt.com";
export const SITE_NAME = "Fishing Report";

export function absoluteUrl(path: string): string {
  return `${SITE_URL}${path}`;
}

/**
 * Only production builds that serve live data may be indexed. Staging and
 * demonstration builds tell search engines to stay away entirely.
 */
export function isIndexableBuild(): boolean {
  return process.env.NEXT_PUBLIC_SITE_ENV === "production" && !isDemonstrationData();
}

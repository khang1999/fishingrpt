/** When a production build may talk to the production analytics projects. */

export const PRODUCTION_HOSTS = ["fishingrpt.com", "www.fishingrpt.com"] as const;
export const POSTHOG_HOST = "https://us.i.posthog.com";

const GA_MEASUREMENT_ID = /^G-[A-Z0-9]+$/;
const POSTHOG_KEY = /^phc_[A-Za-z0-9]+$/;

export interface AnalyticsEnv {
  enabled: boolean;
  siteEnv: string;
  measurementId: string;
  posthogKey: string;
  posthogHost: string;
  debug: boolean;
  appVersion: string;
}

/**
 * The build replaces only literal `process.env.NEXT_PUBLIC_*` reads. Passing `process.env` as an object leaves
 * the browser with an empty object, so analytics would silently stay off. Read each variable by name here.
 */
function buildTimeEnv(): Record<string, string | undefined> {
  return {
    NEXT_PUBLIC_ANALYTICS_ENABLED: process.env.NEXT_PUBLIC_ANALYTICS_ENABLED,
    NEXT_PUBLIC_SITE_ENV: process.env.NEXT_PUBLIC_SITE_ENV,
    NEXT_PUBLIC_GA_MEASUREMENT_ID: process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID,
    NEXT_PUBLIC_POSTHOG_KEY: process.env.NEXT_PUBLIC_POSTHOG_KEY,
    NEXT_PUBLIC_POSTHOG_HOST: process.env.NEXT_PUBLIC_POSTHOG_HOST,
    NEXT_PUBLIC_ANALYTICS_DEBUG: process.env.NEXT_PUBLIC_ANALYTICS_DEBUG,
    NEXT_PUBLIC_APP_VERSION: process.env.NEXT_PUBLIC_APP_VERSION,
  };
}

export function readAnalyticsEnv(env: Record<string, string | undefined> = buildTimeEnv()): AnalyticsEnv {
  const measurementId = env.NEXT_PUBLIC_GA_MEASUREMENT_ID ?? "";
  const posthogKey = env.NEXT_PUBLIC_POSTHOG_KEY ?? "";
  const host = env.NEXT_PUBLIC_POSTHOG_HOST || POSTHOG_HOST;
  return {
    enabled: env.NEXT_PUBLIC_ANALYTICS_ENABLED === "true",
    siteEnv: env.NEXT_PUBLIC_SITE_ENV ?? "development",
    measurementId: GA_MEASUREMENT_ID.test(measurementId) ? measurementId : "",
    posthogKey: POSTHOG_KEY.test(posthogKey) ? posthogKey : "",
    posthogHost: host === POSTHOG_HOST ? host : POSTHOG_HOST,
    debug: env.NEXT_PUBLIC_ANALYTICS_DEBUG === "true",
    appVersion: env.NEXT_PUBLIC_APP_VERSION || "dev",
  };
}

export function isTestRuntime(env: Record<string, string | undefined> = process.env): boolean {
  return env.VITEST === "true" || env.NODE_ENV === "test";
}

export function isProductionHost(hostname: string | null | undefined): boolean {
  return PRODUCTION_HOSTS.includes(hostname as (typeof PRODUCTION_HOSTS)[number]);
}

export interface DeliverySignals {
  enabled: boolean;
  siteEnv: string;
  hostname: string | null;
  consent: "granted" | "denied" | null;
  browserOptOut: boolean;
  internal: boolean;
  automated: boolean;
  test: boolean;
  hasMeasurementId: boolean;
  hasPosthogKey: boolean;
  deviceType: "mobile" | "tablet" | "desktop" | null;
  appVersion: string;
  environment: string;
}

/** True only for a consented visitor on the production site, outside tests and automation. */
export function canDeliver(signals: DeliverySignals): boolean {
  if (signals.test || signals.automated || signals.internal || signals.browserOptOut) return false;
  if (!signals.enabled || signals.siteEnv !== "production") return false;
  if (signals.consent !== "granted") return false;
  if (!isProductionHost(signals.hostname)) return false;
  return signals.hasMeasurementId || signals.hasPosthogKey;
}

/** The banner and the settings control appear only where events could actually be sent. */
export function isAnalyticsConfigured(): boolean {
  if (typeof window === "undefined") return false;
  const env = readAnalyticsEnv();
  if (isTestRuntime() || !env.enabled || env.siteEnv !== "production") return false;
  if (!env.measurementId && !env.posthogKey) return false;
  return isProductionHost(window.location.hostname);
}

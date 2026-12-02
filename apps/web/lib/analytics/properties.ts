import type { Spot } from "@/lib/types";

import { GA_PROPERTY_ALLOWLIST } from "./events";

export type Scalar = string | number | boolean;

const BLOCKED_KEYS = new Set([
  "lat",
  "lon",
  "lng",
  "latitude",
  "longitude",
  "ip",
  "$ip",
  "ip_address",
  "email",
  "query",
  "q",
  "search_text",
  "search_query",
  "raw_query",
  "coordinates",
  "gps",
  "user_agent",
  "password",
  "token",
  "authorization",
  "__proto__",
  "constructor",
  "prototype",
]);

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Drops coordinates, raw search text, and anything that is not a short scalar. */
export function sanitizeProperties(input: Record<string, unknown>): Record<string, Scalar> {
  const out: Record<string, Scalar> = {};
  for (const [key, value] of Object.entries(input)) {
    const normalized = key.trim().toLowerCase();
    if (!normalized || BLOCKED_KEYS.has(normalized)) continue;
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (!trimmed || EMAIL.test(trimmed)) continue;
      out[key] = trimmed.slice(0, 120);
    } else if (typeof value === "number") {
      if (Number.isFinite(value)) out[key] = value;
    } else if (typeof value === "boolean") {
      out[key] = value;
    }
  }
  return out;
}

/** PostHog's own project token. Ingestion rejects any event that lacks it. */
const POSTHOG_PASSTHROUGH_KEYS = new Set(["token"]);

/** Removes sensitive keys and keeps PostHog's nested bookkeeping objects and project token. */
export function cleanEventProperties(properties: Record<string, unknown>): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(properties)) {
    if (POSTHOG_PASSTHROUGH_KEYS.has(key)) {
      clean[key] = value;
      continue;
    }
    if (BLOCKED_KEYS.has(key.trim().toLowerCase())) continue;
    if (value !== null && typeof value === "object") {
      clean[key] = value;
      continue;
    }
    const sanitized = sanitizeProperties({ [key]: value });
    if (Object.prototype.hasOwnProperty.call(sanitized, key)) clean[key] = sanitized[key];
  }
  return clean;
}

export function selectGaProperties(properties: Record<string, Scalar>): Record<string, Scalar> {
  const out: Record<string, Scalar> = {};
  for (const key of GA_PROPERTY_ALLOWLIST) {
    const value = properties[key];
    if (value !== undefined) out[key] = value;
  }
  return out;
}

export function locationProperties(spot: Spot): {
  location_id: string;
  location_name: string;
  state: string;
  country: string;
  location_type: string;
} {
  return {
    location_id: spot.id,
    location_name: spot.name,
    state: spot.stateCode,
    country: spot.countrySlug,
    location_type: spot.type,
  };
}

export function deviceType(width: number): "mobile" | "tablet" | "desktop" {
  if (width < 768) return "mobile";
  if (width < 1024) return "tablet";
  return "desktop";
}

/** Coarse failure class. The provider's message is never sent. */
export function classifyForecastError(state: { status: string; message?: string }): string {
  if (state.status === "unavailable") return "unavailable";
  const message = state.message ?? "";
  const status = /\((\d{3})\)/.exec(message)?.[1];
  if (status === "408" || status === "504") return "timeout";
  if (status) return "http";
  if (/could not be reached|network|failed to fetch/i.test(message)) return "network";
  return "unknown";
}

/** Trailing-slash path without a query or hash, matching the static site's URLs. */
export function canonicalPath(pathname: string): string {
  const path = pathname.split("?")[0]?.split("#")[0] || "/";
  if (path === "/" || path === "") return "/";
  return path.endsWith("/") ? path : `${path}/`;
}

/** Host of an http(s) link that leaves this site, or null for in-site and non-web links. */
export function outboundDomain(href: string, currentHost: string): string | null {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  const host = url.hostname.replace(/^www\./, "");
  const current = currentHost.replace(/^www\./, "");
  if (!host || host === current || host === "fishingrpt.com") return null;
  return host;
}

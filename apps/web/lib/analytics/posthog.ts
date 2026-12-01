import type { AnalyticsEnv } from "./config";
import { cleanEventProperties, type Scalar } from "./properties";

interface PostHogClient {
  init(key: string, options: Record<string, unknown>): void;
  capture(event: string, properties?: Record<string, Scalar>): void;
  opt_in_capturing(): void;
  opt_out_capturing(): void;
}

let client: PostHogClient | null = null;
let loading: Promise<void> | null = null;
let blocked = false;

function stripUrl(value: unknown): unknown {
  if (typeof value !== "string" || !/^https?:\/\//.test(value)) return value;
  try {
    const url = new URL(value);
    url.search = "";
    url.hash = "";
    return url.toString();
  } catch {
    return value;
  }
}

/** Loads PostHog after consent. No autocapture, session replay, surveys, or feature-flag polling. */
export function initPosthog(env: AnalyticsEnv): Promise<void> {
  if (client || blocked || !env.posthogKey || typeof window === "undefined") return Promise.resolve();
  if (loading) return loading;
  loading = import("posthog-js")
    .then(({ default: posthog }) => {
      posthog.init(env.posthogKey, {
        api_host: env.posthogHost,
        autocapture: false,
        capture_pageview: false,
        capture_pageleave: false,
        capture_exceptions: false,
        capture_dead_clicks: false,
        capture_heatmaps: false,
        capture_performance: false,
        rageclick: false,
        disable_session_recording: true,
        disable_surveys: true,
        advanced_disable_flags: true,
        advanced_disable_feature_flags: true,
        person_profiles: "identified_only",
        persistence: "localStorage",
        respect_dnt: true,
        secure_cookie: true,
        cross_subdomain_cookie: false,
        disableDeviceModel: true,
        before_send: (event) => {
          if (!event) return event;
          const properties = event.properties ?? {};
          properties.$current_url = stripUrl(properties.$current_url);
          properties.$referrer = stripUrl(properties.$referrer);
          event.properties = cleanEventProperties(properties as Record<string, unknown>);
          return event;
        },
      });
      posthog.opt_in_capturing();
      client = posthog as unknown as PostHogClient;
    })
    .catch(() => {
      blocked = true;
      loading = null;
    });
  return loading;
}

export function capturePosthog(event: string, properties: Record<string, Scalar>): void {
  if (!client) return;
  try {
    client.capture(event, properties);
  } catch {
    // Ad blockers and SDK failures stop at the analytics boundary.
  }
}

export function optOutPosthog(): void {
  try {
    client?.opt_out_capturing();
  } catch {
    // Ignore.
  }
}

export function optInPosthog(): void {
  try {
    client?.opt_in_capturing();
  } catch {
    // Ignore.
  }
}

export function resetPosthogForTests(): void {
  client = null;
  loading = null;
  blocked = false;
}

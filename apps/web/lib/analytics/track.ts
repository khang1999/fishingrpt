import { isDemonstrationData } from "@/lib/api";

import {
  canDeliver,
  isTestRuntime,
  readAnalyticsEnv,
  type DeliverySignals,
  type AnalyticsEnv,
} from "./config";
import {
  isAutomatedBrowser,
  readBrowserOptOut,
  readDebugFlag,
  readInternalFlag,
  readStoredConsent,
} from "./consent";
import { EVENT_DESTINATIONS, type AnalyticsEventName, type Destination, type EventProperties } from "./events";
import { disableGa4, enableGa4, initGa4, sendGa4 } from "./ga4";
import { capturePosthog, initPosthog, optInPosthog, optOutPosthog } from "./posthog";
import { canonicalPath, deviceType, sanitizeProperties, selectGaProperties, type Scalar } from "./properties";

export type { ForecastSource } from "./events";

type Phase = "idle" | "starting" | "ready";

interface Queued {
  destination: Destination;
  event: string;
  properties: Record<string, Scalar>;
}

let phase: Phase = "idle";
let stopped = false;
let starting: Promise<void> | null = null;
let queue: Queued[] = [];
const recent = new Map<string, number>();
let lastPagePath: string | null = null;

export function forecastSource(): "live" | "demonstration" {
  return isDemonstrationData() ? "demonstration" : "live";
}

/** Collapses strict-mode double effects and chart retries without dropping a later, real repeat. */
export function shouldEmit(key: string, windowMs = 2000): boolean {
  const now = Date.now();
  const previous = recent.get(key);
  if (previous !== undefined && now - previous < windowMs) return false;
  recent.set(key, now);
  return true;
}

export function currentSignals(): DeliverySignals {
  const env = readAnalyticsEnv();
  const storage = typeof localStorage === "undefined" ? null : localStorage;
  const nav = typeof navigator === "undefined" ? null : navigator;
  return {
    enabled: env.enabled,
    siteEnv: env.siteEnv,
    hostname: typeof window === "undefined" ? null : window.location.hostname,
    consent: readStoredConsent(storage),
    browserOptOut: readBrowserOptOut(),
    internal: readInternalFlag(storage),
    automated: isAutomatedBrowser(nav),
    test: isTestRuntime(),
    hasMeasurementId: Boolean(env.measurementId),
    hasPosthogKey: Boolean(env.posthogKey),
    deviceType: typeof window === "undefined" ? null : deviceType(window.innerWidth),
    appVersion: env.appVersion,
    environment: env.siteEnv || "development",
  };
}

export function destinationsFor(event: AnalyticsEventName, signals: DeliverySignals): Destination[] {
  return EVENT_DESTINATIONS[event].filter((destination) =>
    destination === "ga4" ? signals.hasMeasurementId : signals.hasPosthogKey,
  );
}

function withContext(properties: Record<string, Scalar>, signals: DeliverySignals): Record<string, Scalar> {
  return {
    ...properties,
    ...(signals.deviceType ? { device_type: signals.deviceType } : {}),
    app_version: signals.appVersion,
    environment: signals.environment,
  };
}

export function planAnalyticsEvent(
  event: AnalyticsEventName,
  properties: Record<string, unknown>,
  signals: DeliverySignals,
): { destinations: Destination[]; properties: Record<string, Scalar> } | null {
  const safe = withContext(sanitizeProperties(properties), signals);
  if (!canDeliver(signals)) return null;
  const destinations = destinationsFor(event, signals);
  if (destinations.length === 0) return null;
  return { destinations, properties: safe };
}

function debugEnabled(): boolean {
  if (isTestRuntime()) return false;
  return readDebugFlag(typeof localStorage === "undefined" ? null : localStorage, readAnalyticsEnv().debug);
}

function dispatch(item: Queued): void {
  try {
    if (item.destination === "ga4") sendGa4(item.event, item.properties);
    else capturePosthog(item.event, item.properties);
  } catch {
    // Provider failures are ignored.
  }
}

function flush(): void {
  const pending = queue;
  queue = [];
  for (const item of pending) dispatch(item);
}

async function start(env: AnalyticsEnv): Promise<void> {
  const debug = readDebugFlag(typeof localStorage === "undefined" ? null : localStorage, env.debug);
  const configured = { ...env, debug };
  const tasks: Promise<void>[] = [];
  if (configured.measurementId) {
    try {
      initGa4(configured);
    } catch {
      // GA never blocks PostHog or the page.
    }
  }
  if (configured.posthogKey) tasks.push(initPosthog(configured));
  await Promise.all(tasks);
}

function ensureStarted(): void {
  if (phase === "ready" || phase === "starting") return;
  phase = "starting";
  const env = readAnalyticsEnv();
  starting = start(env)
    .catch(() => {
      // One failed provider still leaves the queue to be attempted.
    })
    .then(() => {
      phase = "ready";
      if (!stopped) flush();
      else queue = [];
    });
}

function enqueue(item: Queued): void {
  if (stopped) return;
  if (phase !== "ready") {
    queue.push(item);
    ensureStarted();
    return;
  }
  dispatch(item);
}

/** Records one typed event. Never throws, and does nothing until delivery is allowed. */
export function track<E extends AnalyticsEventName>(event: E, properties: EventProperties[E]): void {
  try {
    const signals = currentSignals();
    const planned = planAnalyticsEvent(event, properties as Record<string, unknown>, signals);
    if (debugEnabled()) {
      console.info("[fishingrpt analytics]", event, planned?.properties ?? sanitizeProperties(properties as Record<string, unknown>), {
        deliver: Boolean(planned),
      });
    }
    if (!planned) return;
    for (const destination of planned.destinations) {
      enqueue({
        destination,
        event,
        properties: destination === "ga4" ? selectGaProperties(planned.properties) : planned.properties,
      });
    }
  } catch {
    // Forecast retrieval must not depend on analytics.
  }
}

export function trackPageView(pathname: string): void {
  const path = canonicalPath(pathname);
  if (path === lastPagePath) return;
  lastPagePath = path;
  const title = typeof document === "undefined" ? "" : document.title;
  track("page_view", title ? { page_path: path, page_title: title } : { page_path: path });
}

/** Stops SDKs that were already loaded. Later grants call `resumeAnalytics`. */
export function shutdownAnalytics(): void {
  stopped = true;
  queue = [];
  try {
    disableGa4();
    optOutPosthog();
  } catch {
    // Ignore.
  }
}

export function resumeAnalytics(): void {
  stopped = false;
  try {
    enableGa4();
    optInPosthog();
  } catch {
    // Ignore.
  }
  if (phase === "idle") ensureStarted();
}

export function resetAnalyticsForTests(): void {
  phase = "idle";
  stopped = false;
  starting = null;
  queue = [];
  recent.clear();
  lastPagePath = null;
}

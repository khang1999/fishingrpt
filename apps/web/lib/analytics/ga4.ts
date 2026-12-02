import { readAnalyticsEnv, type AnalyticsEnv } from "./config";

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

let installed = false;
let blocked = false;

/** Loads gtag when analytics is on for this visitor. Advertising storage and Google Signals stay off. */
export function initGa4(env: AnalyticsEnv): void {
  if (typeof window === "undefined" || installed || !env.measurementId) return;
  installed = true;
  window.dataLayer = window.dataLayer ?? [];
  function gtag() {
    // The gtag snippet stores the Arguments object; a rest array is not equivalent.
    window.dataLayer?.push(arguments);
  }
  window.gtag = gtag as unknown as Window["gtag"];
  const consent = {
    analytics_storage: "granted",
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
    functionality_storage: "denied",
    personalization_storage: "denied",
    security_storage: "granted",
  };
  const config: Record<string, unknown> = {
    send_page_view: false,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    anonymize_ip: true,
  };
  if (env.debug) config.debug_mode = true;
  window.gtag?.("js", new Date());
  window.gtag?.("consent", "default", consent);
  window.gtag?.("set", "ads_data_redaction", true);
  window.gtag?.("config", env.measurementId, config);

  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(env.measurementId)}`;
  script.onerror = () => {
    blocked = true;
  };
  document.head.appendChild(script);
}

export function sendGa4(event: string, properties: Record<string, string | number | boolean>): void {
  if (blocked || typeof window === "undefined" || !window.gtag) return;
  try {
    const params: Record<string, string | number | boolean> = { ...properties };
    if (event === "page_view" && typeof properties.page_path === "string") {
      params.page_location = `https://fishingrpt.com${properties.page_path}`;
    }
    window.gtag("event", event, params);
  } catch {
    // A blocked or broken tag must not surface in the UI.
  }
}

export function disableGa4(): void {
  const id = readAnalyticsEnv().measurementId;
  if (!id || typeof window === "undefined") return;
  (window as unknown as Record<string, boolean>)[`ga-disable-${id}`] = true;
}

export function enableGa4(): void {
  const id = readAnalyticsEnv().measurementId;
  if (!id || typeof window === "undefined") return;
  (window as unknown as Record<string, boolean>)[`ga-disable-${id}`] = false;
}

export function resetGa4ForTests(): void {
  installed = false;
  blocked = false;
}

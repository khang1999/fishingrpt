/**
 * Event registry. Destinations follow the product split: GA4 for acquisition,
 * PostHog for behavior. Three events are specified but not emitted, because the
 * product does not have a fishing dial, a forecast image export, or an embed widget.
 */

export type Destination = "ga4" | "posthog";

export interface LocationProperties {
  location_id: string;
  location_name: string;
  /** Two-letter state code, e.g. "VA". */
  state: string;
  /** Country slug, e.g. "us". */
  country: string;
  location_type: string;
}

export type SearchSource = "typed" | "recent" | "favorite" | "featured" | "city";
export type ShareMethod = "system" | "clipboard" | "prompt";
export type ForecastSource = "live" | "demonstration";
export type GeolocationOutcome = "success" | "denied" | "unavailable" | "timeout" | "unsupported";

export interface EventProperties {
  page_view: { page_path: string; page_title?: string };
  location_viewed: LocationProperties & {
    forecast_date?: string;
    days_ahead?: number;
    forecast_source: ForecastSource;
    is_stale: boolean;
  };
  location_search_started: { search_source: "typed" };
  location_search_completed: { search_result_count: number; search_source: "typed" };
  location_search_no_results: { search_result_count: number; search_source: "typed" };
  location_selected: LocationProperties & { search_source: SearchSource; search_result_count?: number };
  forecast_date_changed: LocationProperties & { forecast_date: string; days_ahead: number };
  weekly_forecast_viewed: LocationProperties & { feature_name: string };
  tide_chart_interacted: LocationProperties & { feature_name: string };
  /** Reserved. No fishing dial exists yet, so nothing emits this. */
  fishing_dial_interacted: LocationProperties & { feature_name: string };
  wind_forecast_viewed: LocationProperties & { feature_name: string };
  weather_forecast_viewed: LocationProperties & { feature_name: string };
  favorite_added: LocationProperties;
  favorite_removed: LocationProperties;
  forecast_shared: LocationProperties & { share_method: ShareMethod };
  /** Reserved. Forecast graphics are not exportable yet. */
  forecast_image_downloaded: LocationProperties & { feature_name: string };
  geolocation_requested: { feature_name: "geolocation" };
  geolocation_result: { feature_name: "geolocation"; error_type: GeolocationOutcome };
  forecast_load_failed: LocationProperties & {
    feature_name: string;
    error_type: string;
    forecast_source: ForecastSource;
    is_stale: boolean;
  };
  forecast_stale_displayed: LocationProperties & {
    feature_name: string;
    forecast_source: ForecastSource;
    is_stale: true;
  };
  settings_changed: { feature_name: string };
  pwa_installed: { feature_name: "pwa" };
  /** Reserved. Embed codes are not offered yet. */
  widget_embed_copied: { feature_name: string };
  outbound_click: { link_domain: string };
}

export type AnalyticsEventName = keyof EventProperties;

/** Events that exist in the registry but have no product surface yet. */
export const RESERVED_EVENTS = [
  "fishing_dial_interacted",
  "forecast_image_downloaded",
  "widget_embed_copied",
] as const satisfies readonly AnalyticsEventName[];

export const EVENT_DESTINATIONS = {
  page_view: ["ga4", "posthog"],
  location_viewed: ["ga4", "posthog"],
  location_search_started: ["posthog"],
  location_search_completed: ["posthog"],
  location_search_no_results: ["posthog"],
  location_selected: ["posthog"],
  forecast_date_changed: ["posthog"],
  weekly_forecast_viewed: ["posthog"],
  tide_chart_interacted: ["posthog"],
  fishing_dial_interacted: ["posthog"],
  wind_forecast_viewed: ["posthog"],
  weather_forecast_viewed: ["posthog"],
  favorite_added: ["posthog"],
  favorite_removed: ["posthog"],
  forecast_shared: ["ga4", "posthog"],
  forecast_image_downloaded: ["ga4", "posthog"],
  geolocation_requested: ["posthog"],
  geolocation_result: ["posthog"],
  forecast_load_failed: ["posthog"],
  forecast_stale_displayed: ["posthog"],
  settings_changed: ["posthog"],
  pwa_installed: ["ga4", "posthog"],
  widget_embed_copied: ["ga4", "posthog"],
  outbound_click: ["ga4"],
} as const satisfies Record<AnalyticsEventName, readonly Destination[]>;

/**
 * GA4 only receives low-cardinality fields, plus the location identity needed
 * for the popular-locations report. Daily dates, search counts, and errors stay in PostHog.
 */
export const GA_PROPERTY_ALLOWLIST = [
  "location_id",
  "location_name",
  "state",
  "country",
  "location_type",
  "device_type",
  "share_method",
  "environment",
  "page_path",
  "page_title",
  "link_domain",
  "feature_name",
] as const;

import { describe, expect, it } from "vitest";

import { getSpot } from "@/lib/catalog";

import { canDeliver, isProductionHost, readAnalyticsEnv, type DeliverySignals } from "./config";
import { browserOptOut, isAutomatedBrowser, rememberDeveloperFlags } from "./consent";
import { EVENT_DESTINATIONS, RESERVED_EVENTS } from "./events";
import {
  canonicalPath,
  classifyForecastError,
  cleanEventProperties,
  deviceType,
  locationProperties,
  outboundDomain,
  sanitizeProperties,
  selectGaProperties,
} from "./properties";
import { noteSearchQuery, selectionSource, type SearchSession } from "./search";
import { planAnalyticsEvent, resetAnalyticsForTests, track } from "./track";

function signals(overrides: Partial<DeliverySignals> = {}): DeliverySignals {
  return {
    enabled: true,
    siteEnv: "production",
    hostname: "fishingrpt.com",
    consent: "granted",
    browserOptOut: false,
    internal: false,
    automated: false,
    test: false,
    hasMeasurementId: true,
    hasPosthogKey: true,
    deviceType: "desktop",
    appVersion: "abc123",
    environment: "production",
    ...overrides,
  };
}

function memoryStore(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return {
    data,
    getItem: (key: string) => (key in data ? data[key] : null),
    setItem: (key: string, value: string) => {
      data[key] = value;
    },
  };
}

describe("analytics delivery", () => {
  it("sends on the production host unless the visitor turned analytics off", () => {
    expect(canDeliver(signals())).toBe(true);
    expect(canDeliver(signals({ consent: null }))).toBe(true);
    expect(canDeliver(signals({ hostname: "www.fishingrpt.com" }))).toBe(true);
    expect(isProductionHost("localhost")).toBe(false);
  });

  it("stays off for development, staging, tests, opt-out, a Settings opt-out, and automation", () => {
    expect(canDeliver(signals({ enabled: false }))).toBe(false);
    expect(canDeliver(signals({ siteEnv: "staging" }))).toBe(false);
    expect(canDeliver(signals({ siteEnv: "development" }))).toBe(false);
    expect(canDeliver(signals({ hostname: "localhost" }))).toBe(false);
    expect(canDeliver(signals({ consent: "denied" }))).toBe(false);
    expect(canDeliver(signals({ browserOptOut: true }))).toBe(false);
    expect(canDeliver(signals({ internal: true }))).toBe(false);
    expect(canDeliver(signals({ automated: true }))).toBe(false);
    expect(canDeliver(signals({ test: true }))).toBe(false);
    expect(canDeliver(signals({ hasMeasurementId: false, hasPosthogKey: false }))).toBe(false);
  });

  it("ignores analytics ids that are not public client tokens", () => {
    expect(
      readAnalyticsEnv({
        NEXT_PUBLIC_GA_MEASUREMENT_ID: "UA-123",
        NEXT_PUBLIC_POSTHOG_KEY: "phx_secret",
        NEXT_PUBLIC_POSTHOG_HOST: "https://evil.example",
      }),
    ).toMatchObject({ measurementId: "", posthogKey: "", posthogHost: "https://us.i.posthog.com" });
  });
});

describe("analytics events", () => {
  const granted = signals();

  it("routes acquisition events to GA4 and product events to PostHog", () => {
    const page = planAnalyticsEvent("page_view", { page_path: "/explore/" }, granted);
    expect(page?.destinations).toEqual(["ga4", "posthog"]);
    const search = planAnalyticsEvent(
      "location_search_no_results",
      { search_result_count: 0, search_source: "typed" },
      granted,
    );
    expect(search?.destinations).toEqual(["posthog"]);
    expect(EVENT_DESTINATIONS.forecast_shared).toEqual(["ga4", "posthog"]);
    expect(EVENT_DESTINATIONS.outbound_click).toEqual(["ga4"]);
    for (const name of RESERVED_EVENTS) expect(EVENT_DESTINATIONS[name].length).toBeGreaterThan(0);
  });

  it("adds context and keeps daily forecast fields out of GA4", () => {
    const planned = planAnalyticsEvent(
      "location_viewed",
      {
        location_id: "rudee-inlet",
        location_name: "Rudee Inlet",
        state: "VA",
        country: "us",
        location_type: "inlet",
        forecast_date: "2026-12-01",
        days_ahead: 0,
        forecast_source: "live",
        is_stale: false,
      },
      granted,
    );
    expect(planned?.properties).toMatchObject({ device_type: "desktop", app_version: "abc123", environment: "production" });
    expect(selectGaProperties(planned?.properties ?? {})).not.toHaveProperty("forecast_date");
    expect(selectGaProperties(planned?.properties ?? {})).toMatchObject({ location_id: "rudee-inlet", state: "VA" });
  });

  it("does not plan a delivery while tests are running", () => {
    resetAnalyticsForTests();
    expect(() => track("page_view", { page_path: "/" })).not.toThrow();
    expect(planAnalyticsEvent("page_view", { page_path: "/" }, signals({ test: true }))).toBeNull();
  });
});

describe("analytics properties", () => {
  it("drops coordinates, raw search text, and email addresses", () => {
    expect(
      sanitizeProperties({
        location_id: "rudee-inlet",
        query: "secret spot",
        lat: 36.83,
        lon: -75.97,
        email: "angler@example.com",
        ip: "203.0.113.5",
        note: "  fine  ",
      }),
    ).toEqual({ location_id: "rudee-inlet", note: "fine" });
  });

  it("removes a sensitive key even when other fields are nested", () => {
    expect(cleanEventProperties({ query: "rudee", $set: { plan: "anonymous" }, location_id: "rudee-inlet" })).toEqual({
      $set: { plan: "anonymous" },
      location_id: "rudee-inlet",
    });
  });

  it("keeps PostHog's project token, which ingestion requires, while still dropping other secrets", () => {
    expect(
      cleanEventProperties({ token: "phc_public", password: "x", authorization: "Bearer y", location_id: "rudee-inlet" }),
    ).toEqual({ token: "phc_public", location_id: "rudee-inlet" });
  });

  it("uses the public location id and not the location's coordinates", () => {
    const spot = getSpot("rudee-inlet");
    expect(spot).toBeTruthy();
    const props = locationProperties(spot!);
    expect(props).toMatchObject({ location_id: "rudee-inlet", state: "VA", country: "us" });
    expect(props).not.toHaveProperty("coordinates");
    expect(JSON.stringify(props)).not.toContain(String(spot!.coordinates.lat));
  });

  it("classifies forecast failures without keeping the provider message", () => {
    expect(classifyForecastError({ status: "unavailable", message: "station removed" })).toBe("unavailable");
    expect(classifyForecastError({ status: "error", message: "Tide predictions could not be reached." })).toBe("network");
    expect(classifyForecastError({ status: "error", message: "Wind and weather forecast could not be loaded (504)." })).toBe(
      "timeout",
    );
    expect(classifyForecastError({ status: "error", message: "Tide predictions could not be loaded (404)." })).toBe("http");
  });

  it("normalizes paths, device size, and outbound hosts", () => {
    expect(canonicalPath("/about")).toBe("/about/");
    expect(canonicalPath("/")).toBe("/");
    expect(deviceType(390)).toBe("mobile");
    expect(deviceType(800)).toBe("tablet");
    expect(deviceType(1280)).toBe("desktop");
    expect(outboundDomain("https://tidesandcurrents.noaa.gov/page?x=1", "fishingrpt.com")).toBe("tidesandcurrents.noaa.gov");
    expect(outboundDomain("https://www.fishingrpt.com/about/", "fishingrpt.com")).toBeNull();
    expect(outboundDomain("mailto:hello@fishingrpt.com", "fishingrpt.com")).toBeNull();
  });
});

describe("search analytics", () => {
  it("emits one start and one settled result, without the query", () => {
    const session: SearchSession = { started: false, reportedQuery: "" };
    expect(noteSearchQuery(session, "ru", 2)).toEqual(["location_search_started", "location_search_completed"]);
    expect(noteSearchQuery(session, "ru", 2)).toEqual([]);
    expect(noteSearchQuery(session, "rudee", 1)).toEqual(["location_search_completed"]);
    expect(noteSearchQuery(session, "zzzz-not-a-place", 0)).toEqual(["location_search_no_results"]);
    expect(noteSearchQuery(session, "  ", 0)).toEqual([]);
    expect(session.started).toBe(false);
    expect(JSON.stringify(noteSearchQuery(session, "pier", 3))).not.toContain("pier");
  });

  it("labels where a selected location came from", () => {
    expect(selectionSource("result:rudee-inlet", "rudee", false)).toBe("typed");
    expect(selectionSource("recent:rudee-inlet", "", false)).toBe("recent");
    expect(selectionSource("favorite:rudee-inlet", "", false)).toBe("favorite");
    expect(selectionSource("city:rudee-inlet", "virginia", true)).toBe("city");
    expect(selectionSource("featured:virginia-beach", "", false)).toBe("featured");
  });
});

describe("analytics consent", () => {
  it("treats Global Privacy Control and Do Not Track as opt-out", () => {
    expect(browserOptOut({ globalPrivacyControl: true, doNotTrack: null })).toBe(true);
    expect(browserOptOut({ doNotTrack: "1" })).toBe(true);
    expect(browserOptOut({ doNotTrack: "0" })).toBe(false);
    expect(isAutomatedBrowser({ webdriver: true, userAgent: "Mozilla" })).toBe(true);
    expect(isAutomatedBrowser({ webdriver: false, userAgent: "Mozilla/5.0 Chrome" })).toBe(false);
  });

  it("remembers a developer exclusion flag and strips it from the URL", () => {
    const store = memoryStore();
    const next = rememberDeveloperFlags(store, "https://fishingrpt.com/about/?analytics_internal=1&analytics_debug=1");
    expect(store.data["fishingrpt:analytics-internal"]).toBe("1");
    expect(store.data["fishingrpt:analytics-debug"]).toBe("1");
    expect(next).toBe("/about/");
  });
});

describe("build-time configuration", () => {
  it("reads the production variables when no object is passed, as the browser bundle does", async () => {
    const { readAnalyticsEnv: read } = await import("./config");
    const before = { ...process.env };
    process.env.NEXT_PUBLIC_ANALYTICS_ENABLED = "true";
    process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID = "G-TESTID1234";
    try {
      expect(read()).toMatchObject({ enabled: true, measurementId: "G-TESTID1234" });
    } finally {
      process.env = before;
    }
  });
});

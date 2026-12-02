"use client";

import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import { isAnalyticsConfigured } from "@/lib/analytics/config";
import {
  readBrowserOptOut,
  readStoredConsent,
  rememberDeveloperFlags,
  writeStoredConsent,
  type ConsentChoice,
} from "@/lib/analytics/consent";
import { outboundDomain } from "@/lib/analytics/properties";
import { resumeAnalytics, shutdownAnalytics, track, trackPageView } from "@/lib/analytics/track";

interface AnalyticsConsentValue {
  /** `denied` when the visitor turned analytics off in Settings. `null` or `granted` mean on. */
  choice: ConsentChoice | null;
  browserOptOut: boolean;
  /** True when this page is the production site and analytics is configured. */
  configured: boolean;
  allow(): void;
  deny(): void;
}

const AnalyticsConsentContext = createContext<AnalyticsConsentValue>({
  choice: null,
  browserOptOut: false,
  configured: false,
  allow: () => {},
  deny: () => {},
});

export function useAnalyticsConsent(): AnalyticsConsentValue {
  return useContext(AnalyticsConsentContext);
}

function storage(): Storage | null {
  try {
    return localStorage;
  } catch {
    return null;
  }
}

/** Page views, outbound links, and install detection. Analytics are on unless the visitor turned them off or the browser sends an opt-out signal. */
export function AnalyticsProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [choice, setChoice] = useState<ConsentChoice | null>(null);
  const [browserOptOut, setBrowserOptOut] = useState(false);
  const [configured, setConfigured] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const store = storage();
    const nextUrl = rememberDeveloperFlags(store, window.location.href);
    if (nextUrl) window.history.replaceState(window.history.state, "", nextUrl);
    setBrowserOptOut(readBrowserOptOut());
    setChoice(readStoredConsent(store));
    setConfigured(isAnalyticsConfigured());
    setLoaded(true);
  }, []);

  const allow = useCallback(() => {
    if (readBrowserOptOut() || !isAnalyticsConfigured()) return;
    writeStoredConsent(storage(), "granted");
    resumeAnalytics();
    setChoice("granted");
    setConfigured(true);
  }, []);

  const deny = useCallback(() => {
    writeStoredConsent(storage(), "denied");
    shutdownAnalytics();
    setChoice("denied");
  }, []);

  useEffect(() => {
    if (!loaded || !configured || choice === "denied" || browserOptOut) return;
    trackPageView(pathname);
  }, [loaded, configured, choice, browserOptOut, pathname]);

  useEffect(() => {
    function onClick(event: MouseEvent) {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest("a");
      if (!anchor) return;
      const domain = outboundDomain(anchor.href, window.location.hostname);
      if (domain) track("outbound_click", { link_domain: domain });
    }
    function onInstalled() {
      track("pwa_installed", { feature_name: "pwa" });
    }
    document.addEventListener("click", onClick);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      document.removeEventListener("click", onClick);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const value = useMemo(
    () => ({ choice, browserOptOut, configured, allow, deny }),
    [choice, browserOptOut, configured, allow, deny],
  );

  return (
    <AnalyticsConsentContext.Provider value={value}>
      {children}
    </AnalyticsConsentContext.Provider>
  );
}

"use client";

import Link from "next/link";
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

/** Consent, page views, outbound links, and install detection. Renders nothing until a choice is needed. */
export function AnalyticsProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [choice, setChoice] = useState<ConsentChoice | null>(null);
  const [browserOptOut, setBrowserOptOut] = useState(false);
  const [configured, setConfigured] = useState(false);

  useEffect(() => {
    const store = storage();
    const nextUrl = rememberDeveloperFlags(store, window.location.href);
    if (nextUrl) window.history.replaceState(window.history.state, "", nextUrl);
    setBrowserOptOut(readBrowserOptOut());
    setChoice(readStoredConsent(store));
    setConfigured(isAnalyticsConfigured());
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
    if (choice !== "granted" || browserOptOut) return;
    trackPageView(pathname);
  }, [choice, browserOptOut, pathname]);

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

  const showNotice = configured && !browserOptOut && choice === null;

  return (
    <AnalyticsConsentContext.Provider value={value}>
      {children}
      {showNotice && <ConsentNotice onAllow={allow} onDeny={deny} />}
    </AnalyticsConsentContext.Provider>
  );
}

function ConsentNotice({ onAllow, onDeny }: { onAllow: () => void; onDeny: () => void }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-50 border-t border-rule bg-surface px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgba(0,0,0,0.06)]">
      <div className="mx-auto flex max-w-[960px] flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[13px] leading-5 text-ink-secondary">
          Anonymous analytics help Fishing Report see which locations and forecasts are useful. No account, no ads, and
          no precise location.{" "}
          <Link href="/privacy/" className="underline decoration-rule underline-offset-2 hover:text-ink">
            Privacy
          </Link>
        </p>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={onDeny}
            className="h-8 rounded-md px-3 text-[13px] text-ink-secondary hover:bg-surface-sunken"
          >
            Don&apos;t allow
          </button>
          <button
            type="button"
            onClick={onAllow}
            className="h-8 rounded-md bg-accent px-3 text-[13px] font-medium text-surface"
          >
            Allow
          </button>
        </div>
      </div>
    </div>
  );
}

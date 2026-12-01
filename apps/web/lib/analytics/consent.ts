/** Consent stored on this browser. A browser privacy signal always wins. */

export const CONSENT_KEY = "fishingrpt:analytics-consent";
export const INTERNAL_KEY = "fishingrpt:analytics-internal";
export const DEBUG_KEY = "fishingrpt:analytics-debug";

export type ConsentChoice = "granted" | "denied";

interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function readStoredConsent(storage: KeyValueStore | null): ConsentChoice | null {
  if (!storage) return null;
  try {
    const value = storage.getItem(CONSENT_KEY);
    return value === "granted" || value === "denied" ? value : null;
  } catch {
    return null;
  }
}

export function writeStoredConsent(storage: KeyValueStore | null, choice: ConsentChoice): void {
  if (!storage) return;
  try {
    storage.setItem(CONSENT_KEY, choice);
  } catch {
    // Private mode can reject storage. The in-memory choice still applies for this page.
  }
}

export function browserOptOut(nav: { doNotTrack?: string | null; globalPrivacyControl?: boolean } | null): boolean {
  if (!nav) return false;
  return nav.globalPrivacyControl === true || nav.doNotTrack === "1";
}

export function readBrowserOptOut(): boolean {
  if (typeof navigator === "undefined") return false;
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  return browserOptOut({ doNotTrack: nav.doNotTrack, globalPrivacyControl: nav.globalPrivacyControl });
}

/** Headless browsers and known audit tools are not visitors. */
export function isAutomatedBrowser(nav: { webdriver?: boolean; userAgent?: string } | null): boolean {
  if (!nav) return false;
  if (nav.webdriver) return true;
  return /bot|crawl|spider|headless|lighthouse|pagespeed|prerender/i.test(nav.userAgent ?? "");
}

export function readInternalFlag(storage: KeyValueStore | null): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(INTERNAL_KEY) === "1";
  } catch {
    return false;
  }
}

export function readDebugFlag(storage: KeyValueStore | null, envDebug: boolean): boolean {
  if (envDebug) return true;
  if (!storage) return false;
  try {
    return storage.getItem(DEBUG_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * `?analytics_internal=1` and `?analytics_debug=1` persist for this browser, then
 * leave the address bar so a shared link does not carry the flag.
 */
export function rememberDeveloperFlags(storage: KeyValueStore | null, href: string): string | null {
  if (!storage) return null;
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  let changed = false;
  if (url.searchParams.get("analytics_internal") === "1") {
    try {
      storage.setItem(INTERNAL_KEY, "1");
    } catch {
      // Ignore storage failures; the flag simply will not stick.
    }
    url.searchParams.delete("analytics_internal");
    changed = true;
  }
  if (url.searchParams.get("analytics_debug") === "1") {
    try {
      storage.setItem(DEBUG_KEY, "1");
    } catch {
      // Ignore storage failures.
    }
    url.searchParams.delete("analytics_debug");
    changed = true;
  }
  if (!changed) return null;
  return `${url.pathname}${url.search}${url.hash}`;
}

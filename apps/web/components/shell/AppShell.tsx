import type { ReactNode } from "react";

import { AnalyticsProvider } from "@/components/analytics/AnalyticsProvider";
import { TooltipProvider } from "@/components/ui/tooltip";
import { PreferencesProvider } from "@/lib/prefs/PreferencesProvider";
import { UserLocationProvider } from "@/lib/user-location";

import { ContextPanel, ContextPanelProvider } from "./ContextPanel";
import { GlobalHeader } from "./GlobalHeader";
import { Sidebar } from "./Sidebar";

/** Persistent application frame: header, sidebar and contextual panel stay mounted across routes. */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <PreferencesProvider>
      <AnalyticsProvider>
        <UserLocationProvider>
          <TooltipProvider delayDuration={300}>
            <ContextPanelProvider>
              <a
                href="#main"
                className="sr-only z-50 rounded-sm bg-surface px-3 py-2 text-sm text-ink focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
              >
                Skip to content
              </a>
              <GlobalHeader />
              <div className="flex">
                <Sidebar />
                <main id="main" tabIndex={-1} className="min-w-0 flex-1 focus:outline-none">
                  {children}
                </main>
                <ContextPanel />
              </div>
            </ContextPanelProvider>
          </TooltipProvider>
        </UserLocationProvider>
      </AnalyticsProvider>
    </PreferencesProvider>
  );
}

"use client";

import { BookOpen, Compass, Database, Info, Settings, Shield, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";

import { SettingsPanel } from "@/components/settings/SettingsPanel";
import { SettingsPopover } from "@/components/settings/SettingsPopover";
import { findSpotByPathname, getSpot, spotContext, spotPath } from "@/lib/catalog";
import { listedArticles } from "@/lib/learn/articles";
import { usePreferences } from "@/lib/prefs/PreferencesProvider";
import { cn } from "@/lib/utils";

import { PersonalLocations } from "./PersonalLocations";
import { SectionNavigation } from "./SectionNavigation";

const rowClass = "flex w-full items-center gap-2.5 rounded-sm px-2 py-1.5 text-left text-[13px]";
const idleClass = "text-ink-secondary hover:bg-surface-sunken/60 hover:text-ink";
const activeClass = "nav-active bg-surface-sunken font-medium text-ink";

function samePath(a: string, b: string) {
  const strip = (p: string) => p.replace(/\/+$/, "") || "/";
  return strip(a) === strip(b);
}

function SidebarLink({
  href,
  icon: Icon,
  active,
  children,
}: {
  href: string;
  icon: LucideIcon;
  active: boolean;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(rowClass, active ? activeClass : idleClass)}
    >
      <Icon aria-hidden className="size-4 shrink-0" strokeWidth={1.75} />
      {children}
    </Link>
  );
}

/** Locations, forecast sections and site links, shared by the desktop sidebar and the mobile drawer. */
export function SidebarContent({ settings = "popover" }: { settings?: "popover" | "inline" }) {
  const pathname = usePathname();
  const { lastViewed } = usePreferences();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const viewing = findSpotByPathname(pathname);
  // Away from a report, the last viewed location stays one click away
  const location = viewing ?? (lastViewed ? getSpot(lastViewed) : undefined);

  const settingsButton = (
    <button
      type="button"
      aria-expanded={settings === "inline" ? settingsOpen : undefined}
      onClick={settings === "inline" ? () => setSettingsOpen((v) => !v) : undefined}
      className={cn(rowClass, idleClass, "data-[state=open]:bg-surface-sunken")}
    >
      <Settings aria-hidden className="size-4 shrink-0" strokeWidth={1.75} />
      Settings
    </button>
  );

  const locations = (
    <>
      <nav aria-label="Locations">
        <SidebarLink href="/explore/" icon={Compass} active={samePath(pathname, "/explore/")}>
          Explore locations
        </SidebarLink>

        {location && (
          <Link
            href={spotPath(location)}
            aria-current={viewing ? "page" : undefined}
            className={cn("mt-1 block rounded-sm px-2 py-1.5", viewing ? activeClass : idleClass)}
          >
            <span className="block truncate text-[13px] font-medium text-ink">{location.name}</span>
            <span className="block truncate text-xs font-normal text-ink-muted">{spotContext(location)}</span>
          </Link>
        )}
      </nav>

      <PersonalLocations currentId={viewing?.id ?? null} shownId={location?.id ?? null} />

      {viewing && <SectionNavigation />}
    </>
  );

  const site = (
    <nav aria-label="Site" className="border-t border-rule px-2 py-2">
      {settings === "popover" ? (
        <SettingsPopover side="right" align="end">
          {settingsButton}
        </SettingsPopover>
      ) : (
        <>
          {settingsButton}
          {settingsOpen && <SettingsPanel className="mb-2 w-full px-2" />}
        </>
      )}
      {listedArticles().length > 0 && (
        <SidebarLink href="/learn/" icon={BookOpen} active={pathname.startsWith("/learn")}>
          Learn
        </SidebarLink>
      )}
      <SidebarLink href="/data-sources/" icon={Database} active={samePath(pathname, "/data-sources/")}>
        Data sources
      </SidebarLink>
      <SidebarLink href="/about/" icon={Info} active={samePath(pathname, "/about/")}>
        About Fishing Report
      </SidebarLink>
      <SidebarLink href="/privacy/" icon={Shield} active={samePath(pathname, "/privacy/")}>
        Privacy
      </SidebarLink>
    </nav>
  );

  // The drawer scrolls as one column so opened settings never squeeze the location list
  if (settings === "inline") {
    return (
      <div className="flex-1 overflow-y-auto">
        <div className="px-2 py-3">{locations}</div>
        {site}
      </div>
    );
  }

  return (
    <>
      <div className="flex-1 overflow-y-auto px-2 py-3">{locations}</div>
      {site}
    </>
  );
}

export function Sidebar() {
  return (
    <aside
      id="app-sidebar"
      aria-label="Sidebar"
      className="app-sidebar sticky top-[var(--header-h)] hidden h-[calc(100dvh-var(--header-h))] w-[var(--sidebar-w)] shrink-0 flex-col border-r border-rule bg-surface-muted lg:flex"
    >
      <SidebarContent />
    </aside>
  );
}

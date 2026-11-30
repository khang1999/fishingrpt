"use client";

import { Compass, Database, Info, Settings, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { SettingsPopover } from "@/components/settings/SettingsPopover";
import { findSpotByPathname, getSpot, spotContext, spotPath } from "@/lib/catalog";
import { usePreferences } from "@/lib/prefs/PreferencesProvider";
import { cn } from "@/lib/utils";

import { PersonalLocations } from "./PersonalLocations";
import { SectionNavigation } from "./SectionNavigation";

const rowClass = "flex w-full items-center gap-2.5 rounded-sm px-2 py-1.5 text-left text-[13px]";
const idleClass = "text-ink-secondary hover:bg-surface-sunken/60 hover:text-ink";
const activeClass = "bg-surface-sunken font-medium text-ink";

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

export function Sidebar() {
  const pathname = usePathname();
  const { lastViewed } = usePreferences();
  const viewing = findSpotByPathname(pathname);
  // Away from a report, the last viewed location stays one click away
  const location = viewing ?? (lastViewed ? getSpot(lastViewed) : undefined);

  return (
    <aside
      aria-label="Sidebar"
      className="sticky top-[var(--header-h)] hidden h-[calc(100dvh-var(--header-h))] w-[var(--sidebar-w)] shrink-0 flex-col border-r border-rule bg-surface-muted lg:flex"
    >
      <div className="flex-1 overflow-y-auto px-2 py-3">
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
      </div>

      <nav aria-label="Site" className="border-t border-rule px-2 py-2">
        <SettingsPopover side="right" align="end">
          <button type="button" className={cn(rowClass, idleClass, "data-[state=open]:bg-surface-sunken")}>
            <Settings aria-hidden className="size-4 shrink-0" strokeWidth={1.75} />
            Settings
          </button>
        </SettingsPopover>
        <SidebarLink href="/data-sources/" icon={Database} active={samePath(pathname, "/data-sources/")}>
          Data sources
        </SidebarLink>
        <SidebarLink href="/about/" icon={Info} active={samePath(pathname, "/about/")}>
          About Fishing Report
        </SidebarLink>
      </nav>
    </aside>
  );
}

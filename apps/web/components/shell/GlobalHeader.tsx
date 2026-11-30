"use client";

import {
  LocateFixed,
  Map as MapIcon,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Ruler,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";

import { Wordmark } from "@/components/brand/Wordmark";
import { LocationSearch } from "@/components/search/LocationSearch";
import { SettingsPopover } from "@/components/settings/SettingsPopover";
import { findSpotByPathname } from "@/lib/catalog";
import { usePreferences } from "@/lib/prefs/PreferencesProvider";
import { useUserLocation } from "@/lib/user-location";

import { AppearanceToggle } from "./AppearanceToggle";
import { HeaderIconButton } from "./HeaderIconButton";
import { MobileDrawer } from "./MobileDrawer";
import { MobileSearch } from "./MobileSearch";

export function GlobalHeader() {
  const router = useRouter();
  const pathname = usePathname();
  const { state, request } = useUserLocation();
  const { sidebarCollapsed, setSidebarCollapsed } = usePreferences();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 flex h-[var(--header-h)] items-center border-b border-rule bg-surface">
      <div className="app-header-brand flex h-full shrink-0 items-center gap-1 pl-2 pr-3 lg:w-[var(--sidebar-w)]">
        <HeaderIconButton
          label="Menu"
          icon={Menu}
          aria-haspopup="dialog"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(true)}
          className="lg:hidden"
        />
        <HeaderIconButton
          label={sidebarCollapsed ? "Show sidebar" : "Hide sidebar"}
          icon={sidebarCollapsed ? PanelLeftOpen : PanelLeftClose}
          aria-expanded={!sidebarCollapsed}
          aria-controls="app-sidebar"
          onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
          className="hidden lg:inline-flex"
        />
        <Link href="/" aria-label="Fishing Report home" className="rounded-sm px-1">
          <Wordmark />
        </Link>
      </div>

      <div className="hidden min-w-0 flex-1 items-center px-1 md:flex lg:px-6">
        <LocationSearch ownsShortcut className="max-w-[560px]" />
      </div>
      <div className="flex-1 md:hidden" />

      <div className="flex shrink-0 items-center gap-0.5 pl-2 pr-2 sm:pr-3">
        <HeaderIconButton
          label="Search locations"
          icon={Search}
          aria-haspopup="dialog"
          onClick={() => setSearchOpen(true)}
          className="md:hidden"
        />
        <HeaderIconButton
          label="Explore map"
          icon={MapIcon}
          onClick={() => {
            const spot = findSpotByPathname(pathname);
            router.push(spot ? `/map/?location=${spot.id}` : "/map/");
          }}
          className="hidden md:inline-flex"
        />
        <HeaderIconButton
          label={state.status === "locating" ? "Finding your location…" : "Use my location"}
          icon={LocateFixed}
          onClick={async () => {
            await request();
            router.push("/explore/#nearby");
          }}
          className="hidden md:inline-flex"
        />
        <SettingsPopover unitsOnly>
          <HeaderIconButton label="Units" icon={Ruler} className="hidden md:inline-flex" />
        </SettingsPopover>
        <AppearanceToggle />
        <SettingsPopover>
          <HeaderIconButton label="Preferences" icon={SlidersHorizontal} className="hidden sm:inline-flex" />
        </SettingsPopover>
      </div>

      <MobileDrawer open={menuOpen} onClose={() => setMenuOpen(false)} />
      <MobileSearch open={searchOpen} onClose={() => setSearchOpen(false)} />
    </header>
  );
}

"use client";

import { LocateFixed, Map as MapIcon, Ruler, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

import { LocationSearch } from "@/components/search/LocationSearch";
import { SettingsPopover } from "@/components/settings/SettingsPopover";
import { findSpotByPathname } from "@/lib/catalog";
import { useUserLocation } from "@/lib/user-location";

import { AppearanceToggle } from "./AppearanceToggle";
import { HeaderIconButton } from "./HeaderIconButton";

export function GlobalHeader() {
  const router = useRouter();
  const pathname = usePathname();
  const { state, request } = useUserLocation();

  return (
    <header className="sticky top-0 z-40 flex h-[var(--header-h)] items-center border-b border-rule bg-surface">
      <div className="flex h-full shrink-0 items-center pl-4 pr-3 lg:w-[var(--sidebar-w)]">
        <Link href="/" className="rounded-sm text-[15px] font-semibold tracking-tight text-ink">
          Fishing Report
        </Link>
      </div>

      <div className="flex min-w-0 flex-1 items-center px-1 lg:px-6">
        <LocationSearch ownsShortcut className="max-w-[560px]" />
      </div>

      <div className="flex shrink-0 items-center gap-0.5 pl-2 pr-3">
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
    </header>
  );
}

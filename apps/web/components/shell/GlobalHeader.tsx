"use client";

import { LocateFixed, Map as MapIcon, Ruler, SlidersHorizontal } from "lucide-react";
import Link from "next/link";

import { LocationSearchInput } from "@/components/search/LocationSearchInput";

import { AppearanceToggle } from "./AppearanceToggle";
import { HeaderIconButton } from "./HeaderIconButton";

export function GlobalHeader() {
  return (
    <header className="sticky top-0 z-40 flex h-[var(--header-h)] items-center border-b border-rule bg-surface">
      <div className="flex h-full shrink-0 items-center pl-4 pr-3 lg:w-[var(--sidebar-w)]">
        <Link
          href="/"
          className="rounded-sm text-[15px] font-semibold tracking-tight text-ink"
        >
          Fishing Report
        </Link>
      </div>

      <div className="flex min-w-0 flex-1 items-center px-1 lg:px-6">
        <LocationSearchInput ownsShortcut className="max-w-[560px]" />
      </div>

      <div className="flex shrink-0 items-center gap-0.5 pl-2 pr-3">
        <HeaderIconButton
          label="Explore map"
          icon={MapIcon}
          disabled
          className="hidden md:inline-flex"
        />
        <HeaderIconButton
          label="Use my location"
          icon={LocateFixed}
          disabled
          className="hidden md:inline-flex"
        />
        <HeaderIconButton
          label="Units"
          icon={Ruler}
          disabled
          className="hidden md:inline-flex"
        />
        <AppearanceToggle />
        <HeaderIconButton
          label="Preferences"
          icon={SlidersHorizontal}
          disabled
          className="hidden sm:inline-flex"
        />
      </div>
    </header>
  );
}

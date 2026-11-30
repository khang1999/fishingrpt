"use client";

import { Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

interface LocationSearchInputProps {
  size?: "header" | "large";
  /** Bind Cmd/Ctrl+K to this input. Only one input on the page should own it. */
  ownsShortcut?: boolean;
  className?: string;
}

export const SEARCH_PLACEHOLDER = "Search a city, inlet, beach, or fishing spot";

export function LocationSearchInput({
  size = "header",
  ownsShortcut = false,
  className,
}: LocationSearchInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [shortcutHint, setShortcutHint] = useState<string | null>(null);

  useEffect(() => {
    if (!ownsShortcut) return;
    setShortcutHint(/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘K" : "Ctrl K");

    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [ownsShortcut]);

  const large = size === "large";

  return (
    <div role="search" className={cn("relative w-full", className)}>
      <Search
        aria-hidden
        strokeWidth={1.75}
        className={cn(
          "pointer-events-none absolute top-1/2 -translate-y-1/2 text-ink-muted",
          large ? "left-3.5 size-5" : "left-2.5 size-4",
        )}
      />
      <input
        ref={inputRef}
        type="search"
        aria-label="Search locations"
        placeholder={SEARCH_PLACEHOLDER}
        autoComplete="off"
        spellCheck={false}
        className={cn(
          "w-full rounded-md border border-rule text-ink placeholder:text-ink-muted",
          "[&::-webkit-search-cancel-button]:appearance-none",
          "focus:border-rule-strong",
          large
            ? "h-12 bg-surface pl-11 pr-4 text-[15px]"
            : "h-9 bg-surface-muted pl-8 pr-16 text-sm focus:bg-surface",
        )}
      />
      {shortcutHint && (
        <kbd className="pointer-events-none absolute right-2 top-1/2 hidden -translate-y-1/2 rounded-sm border border-rule bg-surface px-1.5 font-sans text-[11px] leading-[18px] text-ink-muted sm:block">
          {shortcutHint}
        </kbd>
      )}
    </div>
  );
}

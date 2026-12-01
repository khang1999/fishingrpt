"use client";

import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

import { SPOT_TYPE_LABELS, featuredCities, getCity, getSpot, spotContext, spotPath, spotsInCity } from "@/lib/catalog";
import { locationCount } from "@/lib/catalog/hierarchy";
import { searchCatalog } from "@/lib/catalog/search";
import { usePlaceSearch } from "@/lib/catalog/use-place-search";
import { locationProperties } from "@/lib/analytics/properties";
import { commitSettledSearch, SEARCH_SETTLE_MS, selectionSource, type SearchSession } from "@/lib/analytics/search";
import { track } from "@/lib/analytics/track";
import { formatDistance } from "@/lib/format/units";
import { distanceKm } from "@/lib/geo";
import { usePreferences } from "@/lib/prefs/PreferencesProvider";
import type { CatalogEntry, City, Spot } from "@/lib/types";
import { useUserLocation } from "@/lib/user-location";
import { cn } from "@/lib/utils";

export const SEARCH_PLACEHOLDER = "Search a city, inlet, beach, or fishing spot";

interface Option {
  key: string;
  kind: "spot" | "city" | "back";
  entry: CatalogEntry | null;
  distanceKm: number | null;
}

interface Group {
  id: string;
  label: string | null;
  options: Option[];
}

interface LocationSearchProps {
  size?: "header" | "large";
  /** Bind Cmd/Ctrl+K to this input. Only one input on the page should own it. */
  ownsShortcut?: boolean;
  className?: string;
  /** Called after a fishing spot is chosen, e.g. to close a mobile overlay. */
  onNavigate?: () => void;
  autoFocus?: boolean;
  /** Fill the parent with results always open below the field, for the full-screen mobile search. */
  inline?: boolean;
  /** Control placed beside the field in inline mode, e.g. Cancel. */
  inlineAction?: ReactNode;
}

function samePath(a: string, b: string) {
  const strip = (p: string) => p.replace(/\/+$/, "") || "/";
  return strip(a) === strip(b);
}

/** Global location search: an anchored combobox over the catalog. Typing never fetches forecasts. */
export function LocationSearch({
  size = "header",
  ownsShortcut = false,
  className,
  onNavigate,
  autoFocus = false,
  inline = false,
  inlineAction,
}: LocationSearchProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { recents, favorites, preferences } = usePreferences();
  const { coords } = useUserLocation();
  const inputRef = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const [query, setQuery] = useState("");
  const [openState, setOpen] = useState(false);
  const open = inline || openState;
  const [active, setActive] = useState(0);
  const [expandedCity, setExpandedCity] = useState<string | null>(null);
  const [shortcutHint, setShortcutHint] = useState<string | null>(null);
  // Places beyond the curated catalog; the index loads on the first keystroke
  const morePlaces = usePlaceSearch(expandedCity ? "" : query, coords);
  // Read at the moment a search settles or a result is chosen, so dynamic-only matches count as results
  const morePlacesCount = useRef(0);
  morePlacesCount.current = morePlaces.length;
  const searchSession = useRef<SearchSession>({ started: false, reportedQuery: "" });

  useEffect(() => {
    if (!ownsShortcut) return;
    setShortcutHint(/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘K" : "Ctrl K");
    function onKeyDown(event: globalThis.KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
        setOpen(true);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [ownsShortcut]);

  useEffect(() => {
    if (!open || inline) return;
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open, inline]);

  useEffect(() => {
    const q = query.trim();
    if (!q) {
      searchSession.current = { started: false, reportedQuery: "" };
      return;
    }
    if (expandedCity) return;
    const timer = window.setTimeout(() => commitSettledSearch(searchSession.current, q, searchCatalog(q).length + morePlacesCount.current), SEARCH_SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [query, expandedCity]);

  const groups = useMemo<Group[]>(() => {
    const distance = (entry: CatalogEntry) => (coords ? distanceKm(coords, entry.coordinates) : null);
    const spotOption = (spot: Spot, group: string): Option => ({
      key: `${group}:${spot.id}`,
      kind: "spot",
      entry: spot,
      distanceKm: distance(spot),
    });

    if (expandedCity) {
      const city = getCity(expandedCity);
      if (city) {
        return [
          { id: "back", label: null, options: [{ key: "back", kind: "back", entry: city, distanceKm: null }] },
          {
            id: "city-spots",
            label: `Fishing spots in ${city.name}`,
            options: spotsInCity(city.id).map((s) => spotOption(s, "city")),
          },
        ];
      }
    }

    if (!query.trim()) {
      const known = (ids: string[]) => ids.map(getSpot).filter((s): s is Spot => Boolean(s));
      return [
        {
          id: "recent",
          label: "Recently viewed",
          options: known(recents.slice(0, 5)).map((s) => spotOption(s, "recent")),
        },
        { id: "favorites", label: "Favorites", options: known(favorites).map((s) => spotOption(s, "favorite")) },
        {
          id: "featured",
          label: "Featured destinations",
          options: featuredCities().map((c) => ({
            key: `featured:${c.id}`,
            kind: "city",
            entry: c,
            distanceKm: distance(c),
          })),
        },
      ].filter((g) => g.options.length > 0) as Group[];
    }

    return [
      {
        id: "results",
        label: null,
        options: [
          ...searchCatalog(query, { near: coords }).map((r) => ({
            key: `result:${r.entry.id}`,
            kind: r.entry.kind,
            entry: r.entry,
            distanceKm: r.distanceKm,
          })),
          ...morePlaces.map((m) => spotOption(m.spot, "result")),
        ],
      },
    ];
  }, [query, expandedCity, recents, favorites, coords, morePlaces]);

  const options = groups.flatMap((g) => g.options);
  const activeOption = open ? options[Math.min(active, options.length - 1)] : undefined;

  function choose(option: Option | undefined) {
    if (!option?.entry) return;
    if (option.kind === "back") {
      setExpandedCity(null);
      setActive(0);
      return;
    }
    if (option.kind === "city") {
      setExpandedCity(option.entry.id);
      setActive(1);
      return;
    }
    const spot = option.entry as Spot;
    const q = query.trim();
    if (q) commitSettledSearch(searchSession.current, q, searchCatalog(q).length + morePlacesCount.current);
    track("location_selected", {
      ...locationProperties(spot),
      search_source: selectionSource(option.key, q, expandedCity !== null),
      ...(q ? { search_result_count: searchCatalog(q).length + morePlacesCount.current } : {}),
    });
    const href = spotPath(spot);
    setOpen(false);
    setQuery("");
    setExpandedCity(null);
    inputRef.current?.blur();
    onNavigate?.();
    if (samePath(pathname, href)) window.scrollTo({ top: 0 });
    else router.push(href);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      const delta = event.key === "ArrowDown" ? 1 : -1;
      setActive((i) => (options.length ? (i + delta + options.length) % options.length : 0));
    } else if (event.key === "Enter") {
      if (open && activeOption) {
        event.preventDefault();
        choose(activeOption);
      }
    } else if (event.key === "Escape") {
      // Handled presses are marked so an enclosing overlay only closes on an Escape with nothing to undo
      if (expandedCity) setExpandedCity(null);
      else if (openState && !inline) setOpen(false);
      else if (query) setQuery("");
      else return;
      event.preventDefault();
    } else if (event.key === "Backspace" && expandedCity && !query) {
      setExpandedCity(null);
    }
  }

  const large = size === "large";
  const optionId = (o: Option) => `${listId}-${o.key.replace(/[^a-z0-9-]/gi, "-")}`;
  const unit = preferences.heightUnit === "ft" ? "mi" : "km";

  return (
    <div
      ref={rootRef}
      role="search"
      aria-label={large ? "Find a fishing location" : "Location search"}
      className={cn(inline ? "flex h-full flex-col" : "relative w-full", className)}
    >
      <div className={cn(inline && "flex shrink-0 items-center gap-2 border-b border-rule px-3 py-2.5")}>
        <div className="relative min-w-0 flex-1">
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
            role="combobox"
            aria-label="Search locations"
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={activeOption ? optionId(activeOption) : undefined}
            placeholder={SEARCH_PLACEHOLDER}
            autoComplete="off"
            spellCheck={false}
            autoFocus={autoFocus}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setExpandedCity(null);
              setActive(0);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={onKeyDown}
            className={cn(
              "w-full rounded-md border border-rule text-ink placeholder:text-ink-muted",
              "[&::-webkit-search-cancel-button]:appearance-none",
              "focus:border-rule-strong",
              large
                ? "h-12 bg-surface pl-11 pr-4 text-[15px]"
                : inline
                  ? "h-10 bg-surface-muted pl-8 pr-3 text-base focus:bg-surface"
                  : "h-9 bg-surface-muted pl-8 pr-16 text-sm focus:bg-surface",
            )}
          />
          {shortcutHint && !query && (
            <kbd className="pointer-events-none absolute right-2 top-1/2 hidden -translate-y-1/2 rounded-sm border border-rule bg-surface px-1.5 font-sans text-[11px] leading-[18px] text-ink-muted sm:block">
              {shortcutHint}
            </kbd>
          )}
        </div>
        {inline && inlineAction}
      </div>

      <div
        className={cn(
          inline
            ? "flex-1 overflow-y-auto py-1"
            : "absolute left-0 right-0 top-full z-50 mt-1 max-h-[min(440px,70dvh)] overflow-y-auto rounded-md border border-rule-strong bg-surface py-1 shadow-[0_6px_20px_rgba(0,0,0,0.08)]",
          !open && "hidden",
        )}
      >
        <ul id={listId} role="listbox" aria-label="Locations">
          {groups.map((group) => (
            <li key={group.id} role="presentation">
              {group.label && (
                <div
                  id={`${listId}-${group.id}`}
                  className="px-3 pb-1 pt-2 text-[11px] font-medium uppercase tracking-[0.06em] text-ink-muted"
                >
                  {group.label}
                </div>
              )}
              <ul role="group" aria-labelledby={group.label ? `${listId}-${group.id}` : undefined}>
                {group.options.map((option) => {
                  const index = options.indexOf(option);
                  const selected = option === activeOption;
                  return (
                    <li
                      key={option.key}
                      id={optionId(option)}
                      role="option"
                      aria-selected={selected}
                      onPointerMove={() => setActive(index)}
                      onPointerDown={(e) => e.preventDefault()}
                      onClick={() => choose(option)}
                      className={cn(
                        "flex cursor-pointer items-center gap-3 px-3",
                        inline ? "py-2.5" : "py-1.5",
                        selected && "bg-surface-sunken",
                      )}
                    >
                      <OptionBody option={option} unit={unit} />
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ul>
        {query.trim() && options.length === 0 && (
          <p className="px-3 py-2 text-[13px] text-ink-muted">
            No matching locations. Try a city, inlet, beach or ZIP code.
          </p>
        )}
      </div>
    </div>
  );
}

function OptionBody({ option, unit }: { option: Option; unit: "mi" | "km" }) {
  const entry = option.entry!;
  if (option.kind === "back") {
    return (
      <span className="flex items-center gap-1.5 text-[13px] text-ink-secondary">
        <ChevronLeft aria-hidden className="size-4" strokeWidth={1.75} />
        All results
      </span>
    );
  }
  const context =
    entry.kind === "spot"
      ? `${spotContext(entry)} · ${SPOT_TYPE_LABELS[entry.type]}`
      : `City · ${locationCount(spotsInCity(entry.id).length)}`;
  return (
    <>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-medium text-ink">
          {entry.kind === "city" ? `${entry.name}, ${(entry as City).stateName}` : entry.name}
        </span>
        <span className="block truncate text-xs text-ink-muted">{context}</span>
      </span>
      {option.distanceKm !== null && (
        <span className="shrink-0 text-xs tabular-nums text-ink-muted">{formatDistance(option.distanceKm, unit)}</span>
      )}
      {entry.kind === "city" && (
        <ChevronRight aria-hidden className="size-4 shrink-0 text-ink-muted" strokeWidth={1.75} />
      )}
    </>
  );
}

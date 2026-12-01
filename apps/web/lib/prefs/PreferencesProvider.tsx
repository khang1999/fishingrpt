"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import { locationProperties } from "@/lib/analytics/properties";
import { shouldEmit, track } from "@/lib/analytics/track";
import { getSpot } from "@/lib/catalog";

import {
  DEFAULT_PREFERENCES,
  MAX_RECENTS,
  STORAGE_KEYS,
  parseAppearance,
  parseIdList,
  parsePreferences,
  pushRecent,
  toggleInList,
  type Appearance,
  type Preferences,
} from "./schema";
import { readJson, readString, write } from "./storage";

interface Stored {
  preferences: Preferences;
  appearance: Appearance;
  favorites: string[];
  recents: string[];
  lastViewed: string | null;
  sidebarCollapsed: boolean;
}

const isKnownSpot = (id: string) => Boolean(getSpot(id));

const SETTING_FEATURES = {
  windUnit: "wind_unit",
  heightUnit: "height_unit",
  temperatureUnit: "temperature_unit",
  timeFormat: "time_format",
  tidalWindowHours: "tidal_window",
} as const;

function readStored(): Stored {
  const lastViewed = readString(STORAGE_KEYS.lastViewed);
  return {
    preferences: parsePreferences(readJson(STORAGE_KEYS.preferences)),
    appearance: parseAppearance(readString(STORAGE_KEYS.appearance)),
    favorites: parseIdList(readJson(STORAGE_KEYS.favorites), isKnownSpot),
    recents: parseIdList(readJson(STORAGE_KEYS.recents), isKnownSpot, MAX_RECENTS),
    lastViewed: lastViewed && isKnownSpot(lastViewed) ? lastViewed : null,
    sidebarCollapsed: readString(STORAGE_KEYS.sidebar) === "collapsed",
  };
}

const INITIAL: Stored = {
  preferences: DEFAULT_PREFERENCES,
  appearance: "light",
  favorites: [],
  recents: [],
  lastViewed: null,
  sidebarCollapsed: false,
};

interface PreferencesValue extends Stored {
  /** False until localStorage has been read; decisions based on saved state wait for it. */
  hydrated: boolean;
  setPreference: <K extends keyof Preferences>(key: K, value: Preferences[K]) => void;
  setAppearance: (appearance: Appearance) => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  toggleFavorite: (spotId: string) => void;
  /** Records a viewed location: updates recents and the last viewed location. */
  recordVisit: (spotId: string) => void;
}

const PreferencesContext = createContext<PreferencesValue | null>(null);

function applyAppearance(appearance: Appearance) {
  document.documentElement.dataset.theme = appearance;
}

function applySidebar(collapsed: boolean) {
  document.documentElement.dataset.sidebar = collapsed ? "collapsed" : "expanded";
}

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [stored, setStored] = useState<Stored>(INITIAL);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setStored(readStored());
    setHydrated(true);

    // Keep tabs in sync when another tab changes favorites or settings
    function onStorage(event: StorageEvent) {
      if (event.key === null || event.key.startsWith("fishingrpt:")) {
        const next = readStored();
        setStored(next);
        applyAppearance(next.appearance);
        applySidebar(next.sidebarCollapsed);
      }
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const setPreference = useCallback(<K extends keyof Preferences>(key: K, value: Preferences[K]) => {
    setStored((s) => {
      if (s.preferences[key] === value) return s;
      const preferences = parsePreferences({ ...s.preferences, [key]: value });
      write(STORAGE_KEYS.preferences, preferences);
      if (shouldEmit(`settings_changed:${key}`, 300)) {
        track("settings_changed", { feature_name: SETTING_FEATURES[key] });
      }
      return { ...s, preferences };
    });
  }, []);

  const setAppearance = useCallback((appearance: Appearance) => {
    setStored((s) => {
      if (s.appearance === appearance) return s;
      applyAppearance(appearance);
      write(STORAGE_KEYS.appearance, appearance);
      if (shouldEmit("settings_changed:appearance", 300)) {
        track("settings_changed", { feature_name: "appearance" });
      }
      return { ...s, appearance };
    });
  }, []);

  const setSidebarCollapsed = useCallback((collapsed: boolean) => {
    applySidebar(collapsed);
    write(STORAGE_KEYS.sidebar, collapsed ? "collapsed" : "expanded");
    setStored((s) => ({ ...s, sidebarCollapsed: collapsed }));
  }, []);

  const toggleFavorite = useCallback((spotId: string) => {
    const spot = getSpot(spotId);
    if (!spot) return;
    setStored((s) => {
      const adding = !s.favorites.includes(spotId);
      const favorites = toggleInList(s.favorites, spotId);
      write(STORAGE_KEYS.favorites, favorites);
      const event = adding ? "favorite_added" : "favorite_removed";
      if (shouldEmit(`${event}:${spotId}`, 300)) track(event, locationProperties(spot));
      return { ...s, favorites };
    });
  }, []);

  const recordVisit = useCallback((spotId: string) => {
    if (!isKnownSpot(spotId)) return;
    setStored((s) => {
      const recents = pushRecent(s.recents, spotId);
      write(STORAGE_KEYS.recents, recents);
      write(STORAGE_KEYS.lastViewed, spotId);
      return { ...s, recents, lastViewed: spotId };
    });
  }, []);

  const value = useMemo<PreferencesValue>(
    () => ({ ...stored, hydrated, setPreference, setAppearance, setSidebarCollapsed, toggleFavorite, recordVisit }),
    [stored, hydrated, setPreference, setAppearance, setSidebarCollapsed, toggleFavorite, recordVisit],
  );

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferences(): PreferencesValue {
  const value = useContext(PreferencesContext);
  if (!value) throw new Error("usePreferences must be used inside PreferencesProvider");
  return value;
}

"use client";

import { Info } from "lucide-react";
import { useState } from "react";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { usePreferences } from "@/lib/prefs/PreferencesProvider";
import { TIDAL_WINDOW_MAX, TIDAL_WINDOW_MIN, TIDAL_WINDOW_PRESETS, TIDAL_WINDOW_STEP } from "@/lib/prefs/schema";
import { cn } from "@/lib/utils";

const CUSTOM_OPTIONS = Array.from(
  {
    length: Math.round((TIDAL_WINDOW_MAX - TIDAL_WINDOW_MIN) / TIDAL_WINDOW_STEP) + 1,
  },
  (_, i) => TIDAL_WINDOW_MIN + i * TIDAL_WINDOW_STEP,
);

const isPreset = (h: number) => (TIDAL_WINDOW_PRESETS as readonly number[]).includes(h);

/** Width of the user-selected windows around each tide event. */
export function TidalWindowControl() {
  const { preferences, setPreference } = usePreferences();
  const hours = preferences.tidalWindowHours;
  const [customOpen, setCustomOpen] = useState(false);
  const custom = customOpen || !isPreset(hours);

  const segment = (active: boolean) =>
    cn(
      "h-7 px-2.5 text-xs tabular-nums",
      active ? "bg-accent-soft font-medium text-accent" : "text-ink-secondary hover:bg-surface-sunken hover:text-ink",
    );

  return (
    <div className="flex items-center gap-2">
      <span className="flex items-center gap-1 text-xs text-ink-secondary">
        Tidal windows
        <Tooltip>
          <TooltipTrigger asChild>
            <button type="button" aria-label="About tidal windows" className="rounded-sm text-ink-muted hover:text-ink">
              <Info aria-hidden className="size-3.5" strokeWidth={1.75} />
            </button>
          </TooltipTrigger>
          <TooltipContent className="max-w-xs">
            Shaded periods before and after each high and low tide, at the width you choose. They are a planning aid and do
            not change the fishing activity rating.
          </TooltipContent>
        </Tooltip>
      </span>
      <div
        role="group"
        aria-label="Tidal window width"
        className="flex divide-x divide-rule rounded-md border border-rule"
      >
        {TIDAL_WINDOW_PRESETS.map((h) => (
          <button
            key={h}
            type="button"
            aria-pressed={!custom && hours === h}
            onClick={() => {
              setCustomOpen(false);
              setPreference("tidalWindowHours", h);
            }}
            className={segment(!custom && hours === h)}
          >
            ±{h} h
          </button>
        ))}
        <button type="button" aria-pressed={custom} onClick={() => setCustomOpen(true)} className={segment(custom)}>
          Custom
        </button>
      </div>
      {custom && (
        <select
          aria-label="Custom tidal window"
          value={hours}
          onChange={(e) => setPreference("tidalWindowHours", Number(e.target.value))}
          className="h-7 rounded-md border border-rule bg-surface px-1.5 text-xs tabular-nums text-ink"
        >
          {CUSTOM_OPTIONS.map((h) => (
            <option key={h} value={h}>
              ±{h} h
            </option>
          ))}
        </select>
      )}
    </div>
  );
}

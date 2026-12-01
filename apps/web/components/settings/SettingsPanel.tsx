"use client";

import { useId } from "react";

import { useAnalyticsConsent } from "@/components/analytics/AnalyticsProvider";
import { WIND_UNIT_LABELS, type HeightUnit, type TemperatureUnit, type WindUnit } from "@/lib/format/units";
import type { TimeFormat } from "@/lib/format/time";
import { usePreferences } from "@/lib/prefs/PreferencesProvider";
import { TIDAL_WINDOW_MAX, TIDAL_WINDOW_MIN, TIDAL_WINDOW_STEP, type Appearance } from "@/lib/prefs/schema";
import { cn } from "@/lib/utils";

function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-4 py-1.5">
      <span id={id} className="text-[13px] text-ink-secondary">
        {label}
      </span>
      <div role="radiogroup" aria-labelledby={id} className="flex divide-x divide-rule rounded-md border border-rule">
        {options.map((o) => {
          const selected = o.value === value;
          return (
            <button
              key={String(o.value)}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(o.value)}
              className={cn(
                "h-7 min-w-9 px-2 text-xs tabular-nums",
                selected ? "bg-accent-soft font-medium text-accent" : "text-ink-secondary hover:bg-surface-sunken",
              )}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const WIND = (Object.keys(WIND_UNIT_LABELS) as WindUnit[]).map((u) => ({ value: u, label: WIND_UNIT_LABELS[u] }));
const HEIGHT: { value: HeightUnit; label: string }[] = [
  { value: "ft", label: "ft" },
  { value: "m", label: "m" },
];
const TEMPERATURE: { value: TemperatureUnit; label: string }[] = [
  { value: "F", label: "°F" },
  { value: "C", label: "°C" },
];
const TIME: { value: TimeFormat; label: string }[] = [
  { value: "12h", label: "12-hour" },
  { value: "24h", label: "24-hour" },
];
const APPEARANCE: { value: Appearance; label: string }[] = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];
const WINDOW_OPTIONS = Array.from(
  { length: Math.round((TIDAL_WINDOW_MAX - TIDAL_WINDOW_MIN) / TIDAL_WINDOW_STEP) + 1 },
  (_, i) => TIDAL_WINDOW_MIN + i * TIDAL_WINDOW_STEP,
);

/** Units, time format, tidal window and appearance. Changes apply everywhere immediately and are saved locally. */
export function SettingsPanel({ unitsOnly = false, className }: { unitsOnly?: boolean; className?: string }) {
  const { preferences, setPreference, appearance, setAppearance } = usePreferences();
  const windowId = useId();

  return (
    <div className={cn("w-[300px]", className)}>
      <h2 className="text-[13px] font-semibold text-ink">{unitsOnly ? "Units" : "Settings"}</h2>
      <div className="mt-1.5 divide-y divide-rule">
        <div className="pb-1">
          <Segmented
            label="Wind"
            value={preferences.windUnit}
            options={WIND}
            onChange={(v) => setPreference("windUnit", v)}
          />
          <Segmented
            label="Tide height"
            value={preferences.heightUnit}
            options={HEIGHT}
            onChange={(v) => setPreference("heightUnit", v)}
          />
          <Segmented
            label="Temperature"
            value={preferences.temperatureUnit}
            options={TEMPERATURE}
            onChange={(v) => setPreference("temperatureUnit", v)}
          />
        </div>
        {!unitsOnly && (
          <div className="pt-1">
            <Segmented
              label="Time"
              value={preferences.timeFormat}
              options={TIME}
              onChange={(v) => setPreference("timeFormat", v)}
            />
            <div className="flex items-center justify-between gap-4 py-1.5">
              <label htmlFor={windowId} className="text-[13px] text-ink-secondary">
                Tidal window
              </label>
              <select
                id={windowId}
                value={preferences.tidalWindowHours}
                onChange={(e) => setPreference("tidalWindowHours", Number(e.target.value))}
                className="h-7 rounded-md border border-rule bg-surface px-1.5 text-xs tabular-nums text-ink"
              >
                {WINDOW_OPTIONS.map((h) => (
                  <option key={h} value={h}>
                    ±{h} h
                  </option>
                ))}
              </select>
            </div>
            <Segmented label="Appearance" value={appearance} options={APPEARANCE} onChange={setAppearance} />
            <AnalyticsChoice />
          </div>
        )}
      </div>
      <p className="mt-2 text-xs text-ink-muted">Saved in this browser. No account needed.</p>
    </div>
  );
}

function AnalyticsChoice() {
  const { choice, browserOptOut, configured, allow, deny } = useAnalyticsConsent();
  if (!configured) return null;
  if (browserOptOut) {
    return (
      <p className="py-1.5 text-xs text-ink-muted">
        Analytics stay off because this browser sends a privacy opt-out signal.
      </p>
    );
  }
  return (
    <Segmented
      label="Analytics"
      value={choice === "granted" ? "on" : "off"}
      options={[
        { value: "off", label: "Off" },
        { value: "on", label: "On" },
      ]}
      onChange={(value) => (value === "on" ? allow() : deny())}
    />
  );
}

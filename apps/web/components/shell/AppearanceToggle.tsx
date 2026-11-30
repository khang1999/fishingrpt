"use client";

import { Moon, Sun } from "lucide-react";

import { usePreferences } from "@/lib/prefs/PreferencesProvider";

import { HeaderIconButton } from "./HeaderIconButton";

export function AppearanceToggle() {
  const { appearance, setAppearance } = usePreferences();
  const dark = appearance === "dark";

  return (
    <HeaderIconButton
      label={dark ? "Use light appearance" : "Use dark appearance"}
      icon={dark ? Sun : Moon}
      onClick={() => setAppearance(dark ? "light" : "dark")}
    />
  );
}

"use client";

import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";

import { HeaderIconButton } from "./HeaderIconButton";

export const APPEARANCE_STORAGE_KEY = "fishingrpt:appearance";

type Theme = "light" | "dark";

export function AppearanceToggle() {
  // The no-flash script in the root layout has already set data-theme
  const [theme, setTheme] = useState<Theme>("light");

  useEffect(() => {
    setTheme(document.documentElement.dataset.theme === "dark" ? "dark" : "light");
  }, []);

  const next: Theme = theme === "dark" ? "light" : "dark";

  function toggle() {
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem(APPEARANCE_STORAGE_KEY, next);
    } catch {
      // Storage unavailable (private mode); the choice lasts for this page only
    }
    setTheme(next);
  }

  return (
    <HeaderIconButton
      label={theme === "dark" ? "Use light appearance" : "Use dark appearance"}
      icon={theme === "dark" ? Sun : Moon}
      onClick={toggle}
    />
  );
}

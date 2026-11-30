"use client";

import type { ReactNode } from "react";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

import { SettingsPanel } from "./SettingsPanel";

/** Wraps a trigger button so it opens the compact settings popover. */
export function SettingsPopover({
  children,
  unitsOnly = false,
  side = "bottom",
  align = "end",
}: {
  children: ReactNode;
  unitsOnly?: boolean;
  side?: "top" | "bottom" | "right";
  align?: "start" | "end";
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent side={side} align={align}>
        <SettingsPanel unitsOnly={unitsOnly} />
      </PopoverContent>
    </Popover>
  );
}

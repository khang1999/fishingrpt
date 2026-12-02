"use client";

import { FlaskConical } from "lucide-react";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { isDemonstrationData } from "@/lib/api";

/** Keeps generated forecasts from being mistaken for real conditions. */
export function DemonstrationDataIndicator() {
  if (!isDemonstrationData()) return null;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          className="inline-flex h-6 items-center gap-1.5 rounded-sm border border-rule-strong px-2 text-xs text-ink-secondary hover:text-ink"
        >
          <FlaskConical aria-hidden className="size-3.5" strokeWidth={1.75} />
          <span className="max-sm:hidden">Demonstration data</span>
          <span className="sm:hidden">Demo data</span>
        </button>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs">
        This prototype shows generated forecasts. They do not describe real conditions at this location.
      </TooltipContent>
    </Tooltip>
  );
}

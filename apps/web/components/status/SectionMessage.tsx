"use client";

import { RotateCw } from "lucide-react";

import type { DatasetState } from "@/lib/hooks/dataset-state";
import { cn } from "@/lib/utils";

/** Compact, in-place message for a dataset that is loading, unavailable or failed. */
export function SectionMessage({
  state,
  loadingText,
  className,
}: {
  state: DatasetState<unknown>;
  loadingText: string;
  className?: string;
}) {
  if (state.status === "available" || state.status === "stale") return null;

  return (
    <div
      role={state.status === "error" ? "alert" : "status"}
      className={cn("flex items-center gap-3 text-[13px] text-ink-muted", className)}
    >
      {state.status === "loading" && <span>{loadingText}</span>}
      {state.status === "unavailable" && <span>{state.reason}</span>}
      {state.status === "error" && (
        <>
          <span className="text-ink-secondary">{state.message}</span>
          <button
            type="button"
            onClick={state.retry}
            className="pointer-events-auto inline-flex items-center gap-1 rounded-sm font-medium text-accent hover:underline"
          >
            <RotateCw aria-hidden className="size-3.5" strokeWidth={1.75} />
            Retry
          </button>
        </>
      )}
    </div>
  );
}

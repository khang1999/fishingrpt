"use client";

import { sourceLines, type SourceItem } from "@/lib/forecast/sources";
import { useNow } from "@/lib/hooks/useNow";

/** Unobtrusive provenance for the datasets a section is drawn from. */
export function DataSourceLine({ items, suffix }: { items: SourceItem[]; suffix?: string }) {
  const now = useNow();
  const parts = sourceLines(items, now);
  if (parts.length === 0 && !suffix) return null;
  return <p className="text-xs leading-relaxed text-ink-muted">{[...parts, suffix].filter(Boolean).join(" — ")}</p>;
}

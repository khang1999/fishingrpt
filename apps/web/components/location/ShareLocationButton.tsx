"use client";

import { Check, Share2 } from "lucide-react";
import { useEffect, useState } from "react";

import { locationProperties } from "@/lib/analytics/properties";
import { track } from "@/lib/analytics/track";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { Spot } from "@/lib/types";

/** The address to share: the current report, keeping the selected date but not developer parameters. */
function shareUrl(): string {
  const url = new URL(window.location.href);
  url.searchParams.delete("mock");
  url.hash = "";
  return url.toString();
}

/** Opens the system share sheet where there is one, otherwise copies the link. */
export function ShareLocationButton({ location }: { location: Spot }) {
  const [copied, setCopied] = useState(false);
  const name = location.name;

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  async function share() {
    const url = shareUrl();
    const data = { title: `${name} — Fishing Report`, text: `Tides, fishing times and weather for ${name}`, url };
    if (typeof navigator.share === "function" && navigator.canShare?.(data) !== false) {
      try {
        await navigator.share(data);
        track("forecast_shared", { ...locationProperties(location), share_method: "system" });
        return;
      } catch (error) {
        // Closing the share sheet is not a failure
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      track("forecast_shared", { ...locationProperties(location), share_method: "clipboard" });
    } catch {
      if (window.prompt("Copy this link", url) !== null) {
        track("forecast_shared", { ...locationProperties(location), share_method: "prompt" });
      }
    }
  }

  return (
    <>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-label={`Share ${name}`}
            onClick={share}
            className="inline-flex size-8 items-center justify-center rounded-md text-ink-muted hover:bg-surface-sunken hover:text-ink"
          >
            {copied ? (
              <Check aria-hidden className="size-[18px] text-accent" strokeWidth={2} />
            ) : (
              <Share2 aria-hidden className="size-[17px]" strokeWidth={1.75} />
            )}
          </button>
        </TooltipTrigger>
        <TooltipContent>{copied ? "Link copied" : "Share this forecast"}</TooltipContent>
      </Tooltip>
      <span role="status" className="sr-only">
        {copied ? "Link copied" : ""}
      </span>
    </>
  );
}

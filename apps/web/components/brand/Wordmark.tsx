import { cn } from "@/lib/utils";

import { LOGO_COLORS, MARK_BOX, MARK_LAYERS, type LogoLayer } from "./logo-paths";

const LAYERS = Object.keys(LOGO_COLORS) as LogoLayer[];

/**
 * The Fishing Report mark: a fish over three waves under a crescent. Each layer takes its color
 * from a --logo-* token, so the navy fish becomes light on the dark theme.
 */
export function BrandMark({ className }: { className?: string }) {
  const [x, y, w, h] = MARK_BOX;
  return (
    <svg viewBox={`${x} ${y} ${w} ${h}`} aria-hidden className={cn("h-7 w-auto", className)}>
      {LAYERS.map((layer) => (
        <path key={layer} d={MARK_LAYERS[layer]} fill={`var(--logo-${layer})`} />
      ))}
    </svg>
  );
}

/**
 * Mark and lettering, stacked so the lockup stays compact in the 56 px header. The lettering is
 * live text in a face close to the logo's, not an image.
 */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <BrandMark className="h-8" />
      <span className="flex flex-col font-brand text-[12.5px] uppercase leading-[1.1] tracking-[0.02em]">
        <span className="font-bold text-brand">Fishing</span>
        <span className="font-semibold text-accent">Report</span>
      </span>
    </span>
  );
}

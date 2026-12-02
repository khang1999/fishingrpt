import { ratingDescription } from "@/lib/activity/describe";
import { ACTIVITY_LABELS, ACTIVITY_LEVELS, type ActivityLevel, type MissingInput } from "@/lib/activity/engine";
import { cn } from "@/lib/utils";

import { FISH_PATH } from "./fish";

export function FishIcon({ active, className }: { active: boolean; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 12"
      aria-hidden
      focusable="false"
      className={cn("shrink-0", active ? "text-accent" : "text-rule-strong", className)}
    >
      <path d={FISH_PATH} fill="currentColor" fillRule="evenodd" />
    </svg>
  );
}

export interface FishActivityRatingProps {
  /** Null when the rating cannot be computed. Never rendered as a low rating. */
  level: ActivityLevel | null;
  /** What is missing when `level` is null, for the accessible description. */
  missing?: readonly MissingInput[];
  /** Compact fits table cells and rows; standard fits summary cards. */
  variant?: "compact" | "standard";
  /** The text label beside the fish. On by default. */
  showLabel?: boolean;
  /** Put the label under the fish, for narrow table columns. */
  stacked?: boolean;
  className?: string;
}

const SIZES = {
  compact: { fish: "h-[7px] w-3.5", gap: "gap-[3px]", text: "text-xs" },
  standard: { fish: "h-[11px] w-[22px]", gap: "gap-1", text: "text-[15px]" },
} as const;

/**
 * Traditional four-fish activity rating: 1/4 Low, 2/4 Moderate, 3/4 High, 4/4 Peak. Always four fish in
 * a row; active fish take the brand accent and the rest a muted neutral. The text label and the
 * accessible description carry the rating, so color is never the only signal.
 */
export function FishActivityRating({
  level,
  missing = [],
  variant = "standard",
  showLabel = true,
  stacked = false,
  className,
}: FishActivityRatingProps) {
  const size = SIZES[variant];
  return (
    <span
      role="img"
      aria-label={ratingDescription(level, missing)}
      className={cn(
        "inline-flex whitespace-nowrap",
        stacked ? "flex-col items-start gap-1" : "items-center gap-2",
        className,
      )}
    >
      <span aria-hidden className={cn("inline-flex flex-nowrap items-center", size.gap)}>
        {ACTIVITY_LEVELS.map((n) => (
          <FishIcon key={n} active={level !== null && n <= level} className={size.fish} />
        ))}
      </span>
      {showLabel && (
        <span aria-hidden className={cn("font-medium", size.text, level === null ? "text-ink-muted" : "text-ink")}>
          {level === null ? "Unavailable" : ACTIVITY_LABELS[level]}
        </span>
      )}
    </span>
  );
}

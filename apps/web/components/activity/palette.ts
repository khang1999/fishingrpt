import type { ActivityLevel } from "@/lib/activity/engine";

/**
 * Intensity of the brand accent for each level, as a percentage of the accent over the surface.
 * One accent hue in four steps, shared by the chart lane and its legend so they always agree.
 */
export const ACTIVITY_FILL_PERCENT: Record<ActivityLevel, number> = {
  1: 12,
  2: 30,
  3: 54,
  4: 82,
};

/** CSS fill for legend swatches and any HTML use. */
export function activityFillCss(level: ActivityLevel): string {
  return `color-mix(in srgb, var(--accent) ${ACTIVITY_FILL_PERCENT[level]}%, transparent)`;
}

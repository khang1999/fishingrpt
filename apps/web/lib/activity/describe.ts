import { SOLUNAR_EVENT_LABELS } from "@/lib/format/labels";

import {
  ACTIVITY_LABELS,
  describeMissing,
  type ActivityFactors,
  type ActivityLevel,
  type ActivityReading,
  type MissingInput,
} from "./engine";

export const NOT_A_SAFETY_INDICATOR = "Fishing activity does not account for weather, wind, waves or other hazards.";

export function levelText(level: ActivityLevel): string {
  return `${level}/4 ${ACTIVITY_LABELS[level]}`;
}

/** What holds and what does not at one instant, in plain words. */
export function factorLines(f: ActivityFactors): { present: string[]; absent: string[] } {
  const present: string[] = [];
  const absent: string[] = [];
  if (f.tide) present.push(`moving tide (${f.tide.direction})`);
  else absent.push("slack tide");
  if (f.light) present.push(f.light.kind === "dawn" ? "dawn light" : "dusk light");
  else absent.push("not near sunrise or sunset");
  if (f.solunar) {
    present.push(
      `${f.solunar.type} solunar period (${SOLUNAR_EVENT_LABELS[f.solunar.event].toLowerCase()})`,
    );
  } else absent.push("no solunar period");
  return { present, absent };
}

export function unavailableText(missing: readonly MissingInput[]): string {
  return missing.length === 0 ? "Unavailable" : `Unavailable: needs ${describeMissing(missing)}`;
}

/** "3/4 High: moving tide (rising), dawn light; no solunar period" */
export function readingText(reading: ActivityReading): string {
  if (!reading.available) return unavailableText(reading.missing);
  const { present, absent } = factorLines(reading.factors);
  if (present.length === 0) return `${levelText(reading.level)}: ${absent.join(", ")}`;
  return `${levelText(reading.level)}: ${present.join(", ")}${absent.length > 0 ? `; ${absent.join(", ")}` : ""}`;
}

/**
 * Screen reader description of a rating. Always says what it is based on and what it leaves out.
 */
export function ratingDescription(level: ActivityLevel | null, missing: readonly MissingInput[] = []): string {
  if (level === null) return `Fishing activity unavailable. ${unavailableText(missing)}.`;
  return `Fishing activity ${level} of 4, ${ACTIVITY_LABELS[level]}. Based on tide movement, sunrise and sunset, and solunar periods. ${NOT_A_SAFETY_INDICATOR}`;
}

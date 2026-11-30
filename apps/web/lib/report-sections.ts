export interface ReportSection {
  id: string;
  label: string;
}

/** Order matches PRODUCT_SPEC §5: tides lead, astronomy closes the report. */
export const REPORT_SECTIONS: readonly ReportSection[] = [
  { id: "overview", label: "Overview" },
  { id: "tides", label: "Tides" },
  { id: "fishing-times", label: "Fishing times" },
  { id: "wind", label: "Wind" },
  { id: "weather", label: "Weather" },
  { id: "weekly-planner", label: "Weekly planner" },
  { id: "water-conditions", label: "Water conditions" },
  { id: "astronomy", label: "Sun and moon" },
];

export interface SectionOffset {
  id: string;
  /** Distance from the viewport top to the section top, in px. */
  top: number;
}

/**
 * The active section is the last one whose top has crossed `threshold`
 * (the line just under the sticky header). At the page bottom the final
 * section wins even if it is too short to reach the threshold.
 */
export function getActiveSection(
  offsets: readonly SectionOffset[],
  threshold: number,
  atBottom: boolean,
): string | null {
  if (offsets.length === 0) return null;
  if (atBottom) return offsets[offsets.length - 1].id;

  let active = offsets[0].id;
  for (const { id, top } of offsets) {
    if (top <= threshold) active = id;
    else break;
  }
  return active;
}

import { SectionPlaceholder } from "@/components/status/SectionPlaceholder";
import {
  LOCATION_TYPE_LABELS,
  locationContext,
  type CatalogLocation,
} from "@/lib/catalog";
import { REPORT_SECTIONS } from "@/lib/report-sections";

/** Reserved heights keep layout stable once real section content replaces the placeholders. */
const SECTION_HEIGHTS: Record<string, number> = {
  tides: 320,
  "fishing-times": 240,
  wind: 280,
  weather: 280,
  "weekly-planner": 360,
  "water-conditions": 200,
  astronomy: 240,
};

export function LocationReport({ location }: { location: CatalogLocation }) {
  return (
    <article className="mx-auto w-full max-w-[1120px] px-5 pb-24 pt-6 lg:px-10">
      <section
        id="overview"
        data-report-section
        tabIndex={-1}
        aria-labelledby="location-name"
        className="focus:outline-none"
      >
        <header>
          <h1 id="location-name" className="text-[22px] font-semibold tracking-tight text-ink">
            {location.name}
          </h1>
          <p className="mt-0.5 text-[13px] text-ink-secondary">
            {LOCATION_TYPE_LABELS[location.type]} · {locationContext(location)}
          </p>
        </header>
        <SectionPlaceholder height={88} label="Conditions summary" className="mt-5" />
        <SectionPlaceholder height={420} label="Integrated forecast" className="mt-4" />
      </section>

      {REPORT_SECTIONS.slice(1).map(({ id, label }) => (
        <section
          key={id}
          id={id}
          data-report-section
          tabIndex={-1}
          aria-labelledby={`${id}-heading`}
          className="mt-10 border-t border-rule pt-6 focus:outline-none"
        >
          <h2 id={`${id}-heading`} className="text-base font-semibold text-ink">
            {label}
          </h2>
          <SectionPlaceholder height={SECTION_HEIGHTS[id] ?? 240} label={label} className="mt-3" />
        </section>
      ))}
    </article>
  );
}

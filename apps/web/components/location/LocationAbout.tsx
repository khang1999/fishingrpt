import Link from "next/link";

import { SPOT_TYPE_LABELS, spotPath, spotsInCity } from "@/lib/catalog";
import type { Spot } from "@/lib/types";

function coordinate(value: number, positive: string, negative: string): string {
  return `${Math.abs(value).toFixed(2)}° ${value >= 0 ? positive : negative}`;
}

function timeZoneName(timeZone: string): string {
  const part = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longGeneric" })
    .formatToParts(new Date())
    .find((p) => p.type === "timeZoneName");
  return part?.value ?? timeZone;
}

/**
 * Plain description below the report, rendered into the static HTML for search engines.
 * It states only catalog facts, so it stays true whatever data the report loads.
 */
export function LocationAbout({ location }: { location: Spot }) {
  const type = SPOT_TYPE_LABELS[location.type].toLowerCase();
  const article = /^[aeiou]/.test(type) ? "an" : "a";
  const others = spotsInCity(location.cityId).filter((s) => s.id !== location.id);
  const { lat, lon } = location.coordinates;

  return (
    <section
      aria-labelledby="location-about-heading"
      className="mt-16 max-w-[680px] border-t border-rule pt-6 text-[13px] leading-relaxed text-ink-secondary"
    >
      <h2 id="location-about-heading" className="text-sm font-semibold text-ink">
        About this forecast
      </h2>
      <p className="mt-2">
        {location.name} is {article} {type} in {location.cityName}, {location.stateName}. This report shows predicted
        tides relative to mean lower low water (MLLW), solunar fishing periods, hourly wind and weather, and water
        conditions from nearby stations for the location at {coordinate(lat, "N", "S")}, {coordinate(lon, "E", "W")}.
        All times are in {timeZoneName(location.timezone)}.
      </p>
      <p className="mt-2">
        Fishing periods are astronomical calculations, not predictions of fish activity. Providers, stations and methods
        are listed on{" "}
        <Link href="/data-sources/" className="text-accent underline underline-offset-2">
          Data sources
        </Link>
        .
      </p>
      {others.length > 0 && (
        <>
          <h3 className="mt-4 text-[13px] font-medium text-ink">Other fishing locations in {location.cityName}</h3>
          <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
            {others.map((s) => (
              <li key={s.id}>
                <Link href={spotPath(s)} className="text-accent hover:underline">
                  {s.name}
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

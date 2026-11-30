import type { Metadata } from "next";

import { ProsePage } from "@/components/shell/ProsePage";

export const metadata: Metadata = {
  title: "Data sources",
};

const SOURCES = [
  {
    name: "NOAA CO-OPS",
    detail: "Tide predictions and observed water levels from NOAA tide stations.",
  },
  {
    name: "National Weather Service",
    detail: "Hourly wind, temperature, precipitation and sky forecasts from the NWS gridpoint forecast.",
  },
  {
    name: "Astronomical calculation",
    detail:
      "Sunrise, sunset, twilight, moonrise, moonset, moon phase and the moon transits that define solunar periods, computed for each location.",
  },
];

export default function DataSourcesPage() {
  return (
    <ProsePage title="Data sources">
      <p>
        Every forecast value in Fishing Report comes from a public source or a documented
        calculation. Each section of a report names its source and when it was last updated.
      </p>
      <dl className="divide-y divide-rule border-y border-rule">
        {SOURCES.map((source) => (
          <div key={source.name} className="py-3">
            <dt className="font-medium text-ink">{source.name}</dt>
            <dd className="mt-0.5">{source.detail}</dd>
          </div>
        ))}
      </dl>
      <p>
        This prototype does not yet connect to these sources. Reports use clearly labeled
        demonstration data until the live backend is in place.
      </p>
    </ProsePage>
  );
}

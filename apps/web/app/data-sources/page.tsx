import type { Metadata } from "next";
import Link from "next/link";

import { ProsePage } from "@/components/shell/ProsePage";
import { isDemonstrationData } from "@/lib/api";
import type { SpotFixture } from "@/lib/api/fixture";
import { SPOTS, spotPath } from "@/lib/catalog";
import { pageMetadata } from "@/lib/seo/metadata";
import type { DataSource } from "@/lib/types";

export const metadata: Metadata = pageMetadata({
  title: "Data sources",
  description:
    "Where Fishing Report's tide, wind, weather, water and astronomical data come from, and how it is presented.",
  path: "/data-sources/",
});

const PROVIDERS = [
  {
    name: "NOAA CO-OPS",
    provides: "Tide predictions, tidal current predictions, and water temperature and salinity at tide stations.",
    kind: "Predicted and observed",
  },
  {
    name: "NOAA NDBC",
    provides: "Buoy observations of water temperature and waves.",
    kind: "Observed",
  },
  {
    name: "National Weather Service",
    provides:
      "Hourly forecasts of wind, gusts, temperature, feels-like temperature, precipitation chance, sky cover, humidity and pressure; nearshore wave forecasts.",
    kind: "Forecast",
  },
  {
    name: "Astronomical calculation",
    provides:
      "First and last light, sunrise, sunset, moonrise, moonset, lunar transits, moon phase and illumination, and the solunar periods derived from them.",
    kind: "Calculated",
  },
];

function station(source: DataSource | undefined): string {
  if (!source) return "Not reported";
  const name = source.stationName ?? source.provider;
  const id = source.stationId ? ` (${source.stationId})` : "";
  const nearby = source.isNearbyStation && source.distanceKm !== null ? `, ${source.distanceKm} km away` : "";
  return `${name}${id}${nearby}`;
}

type ResolvedStation = {
  id: string;
  name: string;
  distanceKm: number;
  provider: "coops" | "ndbc";
  confidence: "high" | "medium";
};
type Unavailable = { unavailable: string };
type SpotStations = Record<"tides" | "waterTemperature" | "currents" | "waves", ResolvedStation | Unavailable>;

/** Matches the backend: a station within 2 km counts as at the spot. */
const AT_SPOT_KM = 2;

function resolved(entry: ResolvedStation | Unavailable | undefined): string {
  if (!entry || "unavailable" in entry) return "Not reported";
  const text = station({
    provider: entry.provider === "coops" ? "NOAA CO-OPS" : "NOAA NDBC",
    stationId: entry.id,
    stationName: entry.name,
    kind: "observed",
    isNearbyStation: entry.distanceKm > AT_SPOT_KM,
    distanceKm: entry.distanceKm,
  });
  return entry.confidence === "medium" ? `${text}, approximate` : text;
}

async function stationRows() {
  if (!isDemonstrationData()) {
    const stations = (await import("@/lib/catalog/generated/stations.json")).default as Record<string, SpotStations>;
    return SPOTS.map((spot) => {
      const s = stations[spot.id];
      return {
        spot,
        tides: resolved(s?.tides),
        temperature: resolved(s?.waterTemperature),
        waves: resolved(s?.waves),
        currents: resolved(s?.currents),
      };
    });
  }
  return Promise.all(
    SPOTS.map(async (spot) => {
      const fixture = (await import(`../../fixtures/${spot.id}.json`)).default as SpotFixture;
      const water = "data" in fixture.water ? fixture.water.data : null;
      return {
        spot,
        tides: station(fixture.tides.source),
        temperature: station(water?.temperature?.latest.source),
        waves: station(water?.waves?.source),
        currents: station(water?.currents?.source),
      };
    }),
  );
}

export default async function DataSourcesPage() {
  const rows = await stationRows();
  return (
    <ProsePage title="Data sources" wide>
      <p>
        Every value in a Fishing Report forecast comes from a public provider or a documented calculation. Each report
        section names its source, the station it uses, whether values are observed, forecast, predicted or calculated,
        and when the data was last updated.
      </p>

      <h2>Providers</h2>
      <table className="w-full border-collapse text-[13px]">
        <thead>
          <tr className="border-b border-rule-strong text-left text-xs text-ink-muted">
            <th className="py-1.5 pr-4 font-medium">Provider</th>
            <th className="py-1.5 pr-4 font-medium">Provides</th>
            <th className="py-1.5 font-medium">Kind</th>
          </tr>
        </thead>
        <tbody>
          {PROVIDERS.map((p) => (
            <tr key={p.name} className="border-b border-rule align-top">
              <th scope="row" className="py-2 pr-4 text-left font-medium text-ink">
                {p.name}
              </th>
              <td className="py-2 pr-4">{p.provides}</td>
              <td className="whitespace-nowrap py-2">{p.kind}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>Stations by location</h2>
      <p>
        Measurements are not always taken at the fishing location itself. When a value comes from a station elsewhere,
        the report says so and gives the distance. Each station is chosen for one kind of data at a time and only when
        it is likely to describe the same water: a gauge on the far side of a barrier island is not used, and
        &ldquo;approximate&rdquo; marks a station that is plausible but not certain. Where no station qualifies, the
        report says the data is not available rather than substituting a distant one.
      </p>
      <div className="relative overflow-x-auto">
        <table className="w-full min-w-[720px] border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-rule-strong text-left text-xs text-ink-muted">
              <th className="py-1.5 pr-4 font-medium">Location</th>
              <th className="py-1.5 pr-4 font-medium">Tide predictions</th>
              <th className="py-1.5 pr-4 font-medium">Water temperature</th>
              <th className="py-1.5 pr-4 font-medium">Waves</th>
              <th className="py-1.5 font-medium">Tidal currents</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.spot.id} className="border-b border-rule align-top">
                <th scope="row" className="py-1.5 pr-4 text-left font-medium">
                  <Link href={spotPath(r.spot)} className="text-ink hover:underline">
                    {r.spot.name}
                  </Link>
                </th>
                <td className="py-1.5 pr-4">{r.tides}</td>
                <td className="py-1.5 pr-4">{r.temperature}</td>
                <td className="py-1.5 pr-4">{r.waves}</td>
                <td className="py-1.5">{r.currents}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>Methodology</h2>
      <dl className="divide-y divide-rule border-y border-rule">
        {[
          [
            "Tides",
            "Heights are predictions above mean lower low water (MLLW). Predictions are astronomical and do not include wind-driven setup or storm surge. Tide height and tidal current are separate measurements: slack current does not necessarily occur at high or low water.",
          ],
          [
            "Tidal windows",
            "The shaded windows before and after each high and low tide use the width you choose in settings. They are a personal planning aid and do not change the fishing activity rating.",
          ],
          [
            "Solunar periods",
            "Major periods span about two hours centered on the moon passing overhead or underfoot. Minor periods span about one hour centered on moonrise and moonset. They are traditional astronomical indicators, and scientific tests of them are mostly negative or mixed. They are one of three inputs to the fishing activity rating, shown separately and labeled as traditional.",
          ],
          [
            "Fishing activity",
            "A four-level rating of how many documented factors line up, from tide movement, light and solunar periods. It is not a prediction of catch and not a safety rating. See Fishing activity below.",
          ],
          [
            "Wind",
            "Sustained wind and gusts are forecasts. Directions name where the wind comes from; arrows point the way it blows. No wind speed is labeled good or bad, because suitability depends on the shoreline, the boat and the method.",
          ],
          [
            "Times",
            "All times are shown in the fishing location's own time zone, whatever the time zone of your device.",
          ],
          [
            "Freshness and gaps",
            "Each dataset shows when it was retrieved. Older data that is still usable is shown with its age. When a provider has no data for a location, the report says so rather than showing an estimate or a zero.",
          ],
        ].map(([term, text]) => (
          <div key={term} className="py-2.5">
            <dt className="font-medium text-ink">{term}</dt>
            <dd className="mt-0.5">{text}</dd>
          </div>
        ))}
      </dl>

      <h2 id="fishing-activity">Fishing activity</h2>
      <p>
        Fishing activity rates each hour, and each day, on four levels shown as four fish: 1/4 Low, 2/4 Moderate, 3/4
        High and 4/4 Peak. It is a simple, transparent count, not a prediction. It is the same for every visitor and
        every location, and it can be reproduced from the tide predictions and astronomical calculations shown in the
        report.
      </p>
      <h3 className="text-sm font-semibold text-ink">How an hour is rated</h3>
      <p>
        Each hour starts at 1 and gains one point for each factor that holds at the middle of the hour. The three
        factors count equally, because the evidence does not support any other weighting.
      </p>
      <ul className="list-disc space-y-1.5 pl-5">
        <li>
          <strong className="font-medium text-ink">Moving tide.</strong> The tide is moving except during the first and
          last sixth of each rise or fall between predicted high and low tides. For a sinusoidal tide that is where the
          rate of change is at least half its peak, so slack water is left out without choosing a threshold. Rising and
          falling tides count alike.
        </li>
        <li>
          <strong className="font-medium text-ink">Low light.</strong> Within one hour of sunrise or sunset, widened to
          the whole of civil twilight (first light to last light) when twilight is longer. Studies define dawn and dusk
          differently, so the one hour is a stated convention.
        </li>
        <li>
          <strong className="font-medium text-ink">Solunar period.</strong> Inside a major or minor period. A major and
          a minor period that overlap count once.
        </li>
      </ul>
      <p>
        There is no extra credit for tide and solunar periods overlapping, and moon phase is shown as context but not
        used. A day&rsquo;s rating is the highest level that holds for two consecutive hours. The best fishing times are
        the exact stretches rated High or Peak, with the Peak part called out. Stretches shorter than 30 minutes are not
        listed. Because most days include a dawn, a dusk and a moving tide, day ratings differ less than hourly ones.
      </p>
      <h3 className="text-sm font-semibold text-ink">What the evidence supports</h3>
      <ul className="list-disc space-y-1.5 pl-5">
        <li>
          Tide movement: field studies of nearshore predators find more feeding and higher catch in moving water, most
          clearly on flooding tides, with effects that depend on the site. Slack water is generally not the high phase.
        </li>
        <li>
          Dawn and dusk: many predators are more active in low light, but not all species or methods, and studies
          define the periods differently.
        </li>
        <li>
          Solunar periods: a century-old tradition. Controlled tests are mostly negative or mixed; a trout study of 361
          trips found no relationship between catch and any solunar rating, and minor periods were associated with
          lower catch.
        </li>
        <li>
          Moon phase: small, species-specific effects, such as about 5% more muskellunge caught around new and full
          moon, and none found for trout or striped marlin. Not used in the rating.
        </li>
      </ul>
      <h3 className="text-sm font-semibold text-ink">What it is not</h3>
      <ul className="list-disc space-y-1.5 pl-5">
        <li>Not a probability, not a prediction of catch, and not scientifically validated.</li>
        <li>Not specific to a species, method, water temperature, clarity, bait or fishing pressure.</li>
        <li>
          Not a safety rating. It ignores wind, waves, weather, warnings and every other hazard, so a high rating never
          means conditions are safe. Check the forecast and local warnings.
        </li>
        <li>
          Not affected by your tidal-window setting, which only shades the chart and marks overlaps for your own
          planning.
        </li>
      </ul>
      <p>
        When tide predictions, sunrise and sunset or fishing periods are missing for a time, the rating for that time
        is shown as unavailable rather than as Low. Weather is not an input, so a weather outage never changes it. The
        full method is documented in the project repository as FISHING_ACTIVITY_METHODOLOGY.
      </p>

      {isDemonstrationData() && (
        <p className="text-[13px] text-ink-muted">
          This build does not connect to these providers. Reports use generated demonstration data, labeled on every
          forecast, with the same structure and station metadata the live service uses.
        </p>
      )}
    </ProsePage>
  );
}

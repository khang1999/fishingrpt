import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { DirectoryList } from "@/components/directory/DirectoryList";
import { DirectoryPage, DirectorySection } from "@/components/directory/DirectoryPage";
import { JsonLd } from "@/components/seo/JsonLd";
import { CITIES, SPOT_TYPE_LABELS, spotPath } from "@/lib/catalog";
import {
  cityCrumbs,
  cityPath,
  citySpots,
  findCity,
  formatMiles,
  locationCount,
  nearbyCities,
  statePath,
} from "@/lib/catalog/hierarchy";
import { pageMetadata } from "@/lib/seo/metadata";
import type { City } from "@/lib/types";
import { collectionPageSchema, graph } from "@/lib/seo/structured-data";

type PageProps = { params: Promise<{ country: string; state: string; city: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return CITIES.map((c) => ({ country: c.countrySlug, state: c.stateSlug, city: c.citySlug }));
}

async function resolve(params: PageProps["params"]) {
  const { country, state, city } = await params;
  const match = findCity(country, state, city);
  if (!match) notFound();
  return match;
}

function describe(city: City) {
  const spots = citySpots(city);
  const named = spots.slice(0, 3).map((s) => s.name);
  const rest = spots.length - named.length;
  return {
    title: `${city.name} Fishing Times, Tides & Forecasts`,
    description: `Tide charts, major and minor fishing times, wind and weather for ${named.join(", ")}${rest > 0 ? ` and ${rest} more` : ""} in ${city.name}, ${city.stateName}.`,
    path: cityPath(city),
  };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const city = await resolve(params);
  return pageMetadata({ ...describe(city), noindex: !citySpots(city).some((s) => s.indexable) });
}

export default async function CityPage({ params }: PageProps) {
  const city = await resolve(params);
  const spots = citySpots(city);

  return (
    <DirectoryPage
      crumbs={cityCrumbs(city)}
      title={`${city.name} Fishing Locations`}
      intro={`Tide charts, major and minor fishing times, wind and weather forecasts for ${locationCount(spots.length)} in ${city.name}, ${city.stateName}.`}
    >
      <JsonLd
        data={graph(
          collectionPageSchema(
            describe(city),
            cityCrumbs(city),
            spots.map((s) => ({ name: s.name, path: spotPath(s) })),
          ),
        )}
      />
      <DirectorySection title={`All ${city.name} fishing locations`}>
        <DirectoryList
          items={spots.map((spot) => ({
            href: spotPath(spot),
            name: spot.name,
            detail: SPOT_TYPE_LABELS[spot.type],
          }))}
        />
      </DirectorySection>
      <DirectorySection title="Nearby areas">
        <DirectoryList
          items={nearbyCities(city).map(({ city: other, distanceKm }) => ({
            href: cityPath(other),
            name: `${other.name}, ${other.stateCode}`,
            detail: `${formatMiles(distanceKm)} · ${locationCount(citySpots(other).length)}`,
          }))}
        />
        <p className="mt-4 text-sm">
          <Link href={statePath(city)} className="text-accent hover:underline">
            All {city.stateName} fishing forecasts
          </Link>
        </p>
      </DirectorySection>
    </DirectoryPage>
  );
}

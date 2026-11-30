import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { DirectoryList } from "@/components/directory/DirectoryList";
import { DirectoryPage, DirectorySection } from "@/components/directory/DirectoryPage";
import { SPOT_TYPE_LABELS, spotPath } from "@/lib/catalog";
import {
  cityPath,
  citySpots,
  countries,
  findState,
  locationCount,
  statePath,
  stateCrumbs,
  statesInCountry,
} from "@/lib/catalog/hierarchy";

type PageProps = { params: Promise<{ country: string; state: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return countries().flatMap((c) =>
    statesInCountry(c.countrySlug).map((s) => ({ country: c.countrySlug, state: s.stateSlug })),
  );
}

async function resolve(params: PageProps["params"]) {
  const { country, state } = await params;
  const match = findState(country, state);
  if (!match) notFound();
  return match;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const state = await resolve(params);
  const spots = state.cities.flatMap(citySpots);
  const title = `${state.stateName} Fishing Forecasts, Tides & Fishing Times`;
  const description = `Tide charts, major and minor fishing times, wind and weather for ${locationCount(spots.length)} in ${state.stateName}, including ${state.cities.map((c) => c.name).join(", ")}.`;
  const url = statePath(state);
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url },
    twitter: { title, description },
    ...(spots.some((s) => s.indexable) ? {} : { robots: { index: false, follow: true } }),
  };
}

export default async function StatePage({ params }: PageProps) {
  const state = await resolve(params);
  const spots = state.cities.flatMap(citySpots);
  const others = statesInCountry(state.countrySlug).filter((s) => s.stateSlug !== state.stateSlug);

  return (
    <DirectoryPage
      crumbs={stateCrumbs(state)}
      title={`${state.stateName} Fishing Forecasts`}
      intro={`Tide charts, major and minor fishing times, wind and weather for ${locationCount(spots.length)} in ${state.stateName}.`}
    >
      {state.cities.map((city) => (
        <DirectorySection
          key={city.id}
          title={
            <Link href={cityPath(city)} className="hover:underline">
              {city.name}
            </Link>
          }
        >
          <DirectoryList
            items={citySpots(city).map((spot) => ({
              href: spotPath(spot),
              name: spot.name,
              detail: SPOT_TYPE_LABELS[spot.type],
            }))}
          />
        </DirectorySection>
      ))}
      {others.length > 0 && (
        <DirectorySection title="Other states">
          <DirectoryList
            columns={3}
            items={others.map((s) => ({
              href: statePath(s),
              name: s.stateName,
              detail: locationCount(s.cities.flatMap(citySpots).length),
            }))}
          />
        </DirectorySection>
      )}
    </DirectoryPage>
  );
}

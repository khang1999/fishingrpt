import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { DirectoryList } from "@/components/directory/DirectoryList";
import { DirectoryPage, DirectorySection } from "@/components/directory/DirectoryPage";
import { JsonLd } from "@/components/seo/JsonLd";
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
  type StateGroup,
} from "@/lib/catalog/hierarchy";
import { pageMetadata } from "@/lib/seo/metadata";
import { collectionPageSchema, graph } from "@/lib/seo/structured-data";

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

function describe(state: StateGroup) {
  const spots = state.cities.flatMap(citySpots);
  return {
    title: `${state.stateName} Fishing Forecasts, Tides & Fishing Times`,
    description: `Tide charts, major and minor fishing times, wind and weather for ${locationCount(spots.length)} in ${state.stateName}, including ${state.cities.map((c) => c.name).join(", ")}.`,
    path: statePath(state),
  };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const state = await resolve(params);
  const indexable = state.cities.flatMap(citySpots).some((s) => s.indexable);
  return pageMetadata({ ...describe(state), noindex: !indexable });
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
      <JsonLd
        data={graph(
          collectionPageSchema(
            describe(state),
            stateCrumbs(state),
            state.cities.map((c) => ({ name: c.name, path: cityPath(c) })),
          ),
        )}
      />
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

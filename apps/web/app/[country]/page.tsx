import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { DirectoryPage } from "@/components/directory/DirectoryPage";
import { JsonLd } from "@/components/seo/JsonLd";
import { SPOTS } from "@/lib/catalog";
import {
  citySpots,
  cityPath,
  countries,
  countryPath,
  locationCount,
  statePath,
  statesInCountry,
} from "@/lib/catalog/hierarchy";
import { pageMetadata } from "@/lib/seo/metadata";
import { collectionPageSchema, graph } from "@/lib/seo/structured-data";

type PageProps = { params: Promise<{ country: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return countries().map((c) => ({ country: c.countrySlug }));
}

async function resolve(params: PageProps["params"]) {
  const { country } = await params;
  const match = countries().find((c) => c.countrySlug === country);
  if (!match) notFound();
  return match;
}

function describe(country: { countrySlug: string; countryName: string }) {
  return {
    title: "Fishing Forecasts by State: Tides & Fishing Times",
    description: `Tide charts, major and minor fishing times, wind and weather for coastal fishing locations across the ${country.countryName}, organized by state and city.`,
    path: countryPath(country.countrySlug),
  };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  return pageMetadata(describe(await resolve(params)));
}

export default async function CountryPage({ params }: PageProps) {
  const country = await resolve(params);
  const states = statesInCountry(country.countrySlug);
  const total = SPOTS.filter((s) => s.countrySlug === country.countrySlug).length;

  return (
    <DirectoryPage
      crumbs={[{ name: country.countryName, path: countryPath(country.countrySlug) }]}
      title="Fishing Forecasts by State"
      intro={`Tide charts, fishing times, wind and weather for ${locationCount(total)} in ${states.length} states. Choose a state or city to see every location in it.`}
    >
      <JsonLd
        data={graph(
          collectionPageSchema(
            describe(country),
            [{ name: country.countryName, path: countryPath(country.countrySlug) }],
            states.map((s) => ({ name: s.stateName, path: statePath(s) })),
          ),
        )}
      />
      <ul className="mt-8 border-t border-rule">
        {states.map((state) => (
          <li
            key={state.stateSlug}
            className="grid gap-x-8 gap-y-1 border-b border-rule py-3 text-sm sm:grid-cols-[200px_1fr_auto] sm:items-baseline"
          >
            <Link href={statePath(state)} className="font-semibold text-ink hover:underline">
              {state.stateName}
            </Link>
            <span className="flex flex-wrap gap-x-5 gap-y-1">
              {state.cities.map((city) => (
                <Link key={city.id} href={cityPath(city)} className="text-accent hover:underline">
                  {city.name}
                </Link>
              ))}
            </span>
            <span className="text-[13px] text-ink-muted">{locationCount(state.cities.flatMap(citySpots).length)}</span>
          </li>
        ))}
      </ul>
    </DirectoryPage>
  );
}

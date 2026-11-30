import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { LocationAbout } from "@/components/location/LocationAbout";
import { LocationReport } from "@/components/location/LocationReport";
import { WeekTideTable } from "@/components/location/WeekTideTable";
import { JsonLd } from "@/components/seo/JsonLd";
import { SPOTS, findSpotBySlugs, spotPath } from "@/lib/catalog";
import { spotCrumbs } from "@/lib/catalog/hierarchy";
import { loadWeekForecast } from "@/lib/forecast/prerender";
import { pageMetadata } from "@/lib/seo/metadata";
import { ogImage } from "@/lib/seo/og";
import { graph, spotPageSchema } from "@/lib/seo/structured-data";
import type { Spot } from "@/lib/types";

interface RouteParams {
  country: string;
  state: string;
  city: string;
  location: string;
}

type PageProps = { params: Promise<RouteParams> };

export const dynamicParams = false;

export function generateStaticParams(): RouteParams[] {
  return SPOTS.map((l) => ({
    country: l.countrySlug,
    state: l.stateSlug,
    city: l.citySlug,
    location: l.slug,
  }));
}

async function resolve(params: PageProps["params"]) {
  const { country, state, city, location } = await params;
  return findSpotBySlugs(country, state, city, location);
}

function describe(location: Spot) {
  return {
    title: `${location.name} Fishing Times, Tides & Forecast Today`,
    description: `Today's high and low tides, major and minor fishing times, hourly wind, weather and the 7-day fishing forecast for ${location.name}, ${location.cityName}, ${location.stateName}.`,
  };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const location = await resolve(params);
  if (!location) return {};
  return pageMetadata({
    ...describe(location),
    path: spotPath(location),
    image: ogImage(location),
    noindex: !location.indexable,
  });
}

export default async function LocationPage({ params }: PageProps) {
  const location = await resolve(params);
  if (!location) notFound();
  const week = await loadWeekForecast(location);
  return (
    <>
      <JsonLd data={graph(spotPageSchema(location, describe(location), spotCrumbs(location)))} />
      <LocationReport location={location}>
        {week && <WeekTideTable location={location} week={week} />}
        <LocationAbout location={location} />
      </LocationReport>
    </>
  );
}

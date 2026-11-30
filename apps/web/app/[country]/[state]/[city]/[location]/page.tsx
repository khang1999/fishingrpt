import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { LocationReport } from "@/components/location/LocationReport";
import { LOCATIONS, findLocationBySlugs } from "@/lib/catalog";

interface RouteParams {
  country: string;
  state: string;
  city: string;
  location: string;
}

type PageProps = { params: Promise<RouteParams> };

export const dynamicParams = false;

export function generateStaticParams(): RouteParams[] {
  return LOCATIONS.map((l) => ({
    country: l.countrySlug,
    state: l.stateSlug,
    city: l.citySlug,
    location: l.slug,
  }));
}

async function resolve(params: PageProps["params"]) {
  const { country, state, city, location } = await params;
  return findLocationBySlugs(country, state, city, location);
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const location = await resolve(params);
  if (!location) return {};
  return {
    title: `${location.name} tides and fishing times`,
    description: `Tide predictions, solunar fishing times, wind and weather for ${location.name}, ${location.cityName}, ${location.stateName}.`,
  };
}

export default async function LocationPage({ params }: PageProps) {
  const location = await resolve(params);
  if (!location) notFound();
  return <LocationReport location={location} />;
}

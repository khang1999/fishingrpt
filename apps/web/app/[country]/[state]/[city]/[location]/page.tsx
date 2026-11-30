import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { LocationAbout } from "@/components/location/LocationAbout";
import { LocationReport } from "@/components/location/LocationReport";
import { SPOTS, findSpotBySlugs, spotPath } from "@/lib/catalog";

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

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const location = await resolve(params);
  if (!location) return {};
  const title = `${location.name} tides and fishing times`;
  const description = `Tide predictions, solunar fishing times, wind and weather for ${location.name}, ${location.cityName}, ${location.stateName}.`;
  return {
    title,
    description,
    alternates: { canonical: spotPath(location) },
    openGraph: { title, description, url: spotPath(location), type: "website", siteName: "Fishing Report" },
  };
}

export default async function LocationPage({ params }: PageProps) {
  const location = await resolve(params);
  if (!location) notFound();
  return (
    <LocationReport location={location}>
      <LocationAbout location={location} />
    </LocationReport>
  );
}

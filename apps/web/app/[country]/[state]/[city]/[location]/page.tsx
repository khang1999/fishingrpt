import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { LocationAbout } from "@/components/location/LocationAbout";
import { LocationReport } from "@/components/location/LocationReport";
import { SPOTS, findSpotBySlugs, spotPath } from "@/lib/catalog";
import { SITE_NAME } from "@/lib/site";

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
  const title = `${location.name} Fishing Times, Tides & Forecast Today`;
  const description = `Today's high and low tides, major and minor fishing times, hourly wind, weather and the 7-day fishing forecast for ${location.name}, ${location.cityName}, ${location.stateName}.`;
  const url = spotPath(location);
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, type: "website", siteName: SITE_NAME, locale: "en_US" },
    twitter: { card: "summary_large_image", title, description },
    // Every page of a non-indexable build is already noindex through the root layout
    ...(location.indexable ? {} : { robots: { index: false, follow: true } }),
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

import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { LocationAbout } from "@/components/location/LocationAbout";
import { LocationReport } from "@/components/location/LocationReport";
import { getPlace, spotFromPlace } from "@/lib/catalog/places";
import { pageMetadata } from "@/lib/seo/metadata";

type PageProps = { searchParams: Promise<{ id?: string }> };

export const dynamic = "force-dynamic"; // Always render at request time

export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  const { id } = await searchParams;
  if (!id) return {};

  const place = getPlace(id);
  if (!place) return {};

  const spot = spotFromPlace(place);
  return pageMetadata({
    title: `${place.name} Fishing Times & Tides`,
    description: `Today's tides, fishing times, and forecast for ${place.name}, ${place.state ?? "USA"}.`,
    path: `/place?id=${encodeURIComponent(id)}`,
    noindex: true, // Dynamic places are not indexed
  });
}

export default async function PlacePage({ searchParams }: PageProps) {
  const { id } = await searchParams;
  if (!id) notFound();

  const place = getPlace(id);
  if (!place) notFound();

  const spot = spotFromPlace(place);

  return (
    <LocationReport location={spot}>
      <LocationAbout location={spot} />
    </LocationReport>
  );
}

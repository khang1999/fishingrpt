"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

import { LocationAbout } from "@/components/location/LocationAbout";
import { LocationReport } from "@/components/location/LocationReport";
import { getPlace, spotFromPlace } from "@/lib/catalog/places";

function PlaceContent() {
  const searchParams = useSearchParams();
  const id = searchParams.get("id");

  if (!id) {
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <h1 className="text-2xl font-semibold">Missing Location</h1>
        <p className="mt-2 text-muted-foreground">
          Please provide a location ID in the URL, e.g. /place?id=rudee-inlet
        </p>
      </div>
    );
  }

  const place = getPlace(id);
  if (!place) {
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <h1 className="text-2xl font-semibold">Location Not Found</h1>
        <p className="mt-2 text-muted-foreground">
          The location "{id}" could not be found in our database.
        </p>
      </div>
    );
  }

  const spot = spotFromPlace(place);

  return (
    <LocationReport location={spot}>
      <LocationAbout location={spot} />
    </LocationReport>
  );
}

export default function PlacePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[50vh] items-center justify-center">
          <div className="animate-pulse text-muted-foreground">Loading location...</div>
        </div>
      }
    >
      <PlaceContent />
    </Suspense>
  );
}

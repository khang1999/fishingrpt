"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

import { LocationReport } from "@/components/location/LocationReport";
import { getSpot, spotPath } from "@/lib/catalog";
import { loadPlaceIndex, spotFromPlace } from "@/lib/catalog/places";
import type { Spot } from "@/lib/types";

type State = { status: "loading" } | { status: "ready"; spot: Spot } | { status: "missing" } | { status: "failed" };

function Message({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="mt-2 text-muted-foreground">{children}</p>
    </div>
  );
}

function Loading() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center">
      <div className="animate-pulse text-muted-foreground">Loading location...</div>
    </div>
  );
}

function PlaceContent() {
  const router = useRouter();
  const id = useSearchParams().get("id");
  const [state, setState] = useState<State>({ status: "loading" });

  useEffect(() => {
    if (!id) return;
    // A curated place has a canonical page; send people there rather than serve a second copy
    const curated = getSpot(id);
    if (curated) {
      router.replace(spotPath(curated));
      return;
    }
    let live = true;
    setState({ status: "loading" });
    loadPlaceIndex()
      .then((index) => {
        if (!live) return;
        const place = index.byId.get(id);
        setState(place ? { status: "ready", spot: spotFromPlace(place) } : { status: "missing" });
      })
      .catch(() => live && setState({ status: "failed" }));
    return () => {
      live = false;
    };
  }, [id, router]);

  if (!id) return <Message title="Missing location">Choose a place with the search box.</Message>;
  if (getSpot(id)) return <Loading />;
  if (state.status === "loading") return <Loading />;
  if (state.status === "failed") {
    return (
      <Message title="Could not load locations">
        The list of places did not load. Check your connection and reload the page.
      </Message>
    );
  }
  if (state.status === "missing") {
    return <Message title="Location not found">We have no place with that ID. Try searching for it by name.</Message>;
  }

  return (
    <LocationReport location={state.spot}>
      <p className="mt-12 max-w-[680px] border-t border-rule pt-6 text-[13px] leading-relaxed text-ink-secondary">
        This place is listed from public U.S. place names and does not have a page of its own. Every source
        station above is named with its distance; where no station reliably represents the place, that section
        says so.
      </p>
    </LocationReport>
  );
}

export default function PlacePage() {
  return (
    <Suspense fallback={<Loading />}>
      <PlaceContent />
    </Suspense>
  );
}

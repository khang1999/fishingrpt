"use client";

import { createContext, useContext, type ReactNode } from "react";

import type { Spot } from "@/lib/types";

const LocationScopeContext = createContext<Spot | null>(null);

/** The fishing location whose forecast is on screen, for analytics only. */
export function LocationScope({ location, children }: { location: Spot; children: ReactNode }) {
  return <LocationScopeContext.Provider value={location}>{children}</LocationScopeContext.Provider>;
}

export function useLocationScope(): Spot | null {
  return useContext(LocationScopeContext);
}

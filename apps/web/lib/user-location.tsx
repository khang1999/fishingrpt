"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

import { track } from "@/lib/analytics/track";
import type { Coordinates } from "@/lib/types";

export type UserLocationState =
  | { status: "idle" }
  | { status: "locating" }
  | { status: "located"; coords: Coordinates }
  | { status: "denied" }
  | { status: "unavailable"; message: string };

interface UserLocationValue {
  state: UserLocationState;
  coords: Coordinates | null;
  /** Asks the browser for the visitor's position. Only call this from an explicit user action. */
  request: () => Promise<Coordinates | null>;
}

const UserLocationContext = createContext<UserLocationValue | null>(null);

/** The visitor's position, kept in memory for this visit only and never requested automatically. */
export function UserLocationProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<UserLocationState>({ status: "idle" });

  const request = useCallback(
    () =>
      new Promise<Coordinates | null>((resolve) => {
        track("geolocation_requested", { feature_name: "geolocation" });
        if (!("geolocation" in navigator)) {
          track("geolocation_result", { feature_name: "geolocation", error_type: "unsupported" });
          setState({ status: "unavailable", message: "This browser cannot share its location." });
          resolve(null);
          return;
        }
        setState({ status: "locating" });
        navigator.geolocation.getCurrentPosition(
          (position) => {
            const coords = { lat: position.coords.latitude, lon: position.coords.longitude };
            track("geolocation_result", { feature_name: "geolocation", error_type: "success" });
            setState({ status: "located", coords });
            resolve(coords);
          },
          (error) => {
            const errorType =
              error.code === error.PERMISSION_DENIED
                ? "denied"
                : error.code === error.TIMEOUT
                  ? "timeout"
                  : "unavailable";
            track("geolocation_result", { feature_name: "geolocation", error_type: errorType });
            setState(
              error.code === error.PERMISSION_DENIED
                ? { status: "denied" }
                : { status: "unavailable", message: "Your location could not be determined." },
            );
            resolve(null);
          },
          { enableHighAccuracy: false, timeout: 10_000, maximumAge: 600_000 },
        );
      }),
    [],
  );

  const value = useMemo(
    () => ({ state, coords: state.status === "located" ? state.coords : null, request }),
    [state, request],
  );
  return <UserLocationContext.Provider value={value}>{children}</UserLocationContext.Provider>;
}

export function useUserLocation(): UserLocationValue {
  const value = useContext(UserLocationContext);
  if (!value) throw new Error("useUserLocation must be used inside UserLocationProvider");
  return value;
}

export function userLocationMessage(state: UserLocationState): string | null {
  if (state.status === "denied") return "Location access was not allowed. Search and the map work without it.";
  if (state.status === "unavailable") return `${state.message} Search and the map work without it.`;
  return null;
}

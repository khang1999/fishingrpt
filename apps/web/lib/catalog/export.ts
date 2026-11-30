import { SPOTS } from "./index";

/** Path of the backend copy, relative to the repository root. */
export const BACKEND_CATALOG_PATH = "services/backend/src/fishingrpt/locations/catalog.json";

/** The fields the backend needs to resolve stations and compute local days for each spot. */
export function backendCatalog() {
  return {
    spots: SPOTS.map((s) => ({
      id: s.id,
      name: s.name,
      type: s.type,
      cityName: s.cityName,
      stateName: s.stateName,
      coordinates: s.coordinates,
      timezone: s.timezone,
    })),
  };
}

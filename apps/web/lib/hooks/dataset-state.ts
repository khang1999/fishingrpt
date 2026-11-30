import type { DatasetMeta, DatasetResult } from "@/lib/types";

/** The five states every report section distinguishes (PRODUCT_SPEC §22). */
export type DatasetState<T> =
  | { status: "loading" }
  | { status: "available"; data: T; meta: DatasetMeta }
  | { status: "stale"; data: T; meta: DatasetMeta }
  | { status: "unavailable"; reason: string }
  | { status: "error"; message: string; retry: () => void };

/** A dataset past its expiry is shown as stale even if the provider reported it as available. */
export function toDatasetState<T>(result: DatasetResult<T>, now: number): DatasetState<T> {
  if (result.status === "unavailable") return result;
  const expired = Date.parse(result.meta.expiresAt) <= now;
  return {
    status: result.status === "stale" || expired ? "stale" : "available",
    data: result.data,
    meta: result.meta,
  };
}

/** Data a section can render: available, or stale with its age shown. */
export function usableData<T>(state: DatasetState<T>): T | null {
  return state.status === "available" || state.status === "stale" ? state.data : null;
}

import { afterEach, describe, expect, it, vi } from "vitest";

import { isIndexableBuild } from "./site";

afterEach(() => vi.unstubAllEnvs());

describe("isIndexableBuild", () => {
  it("is true only for production builds with a live forecast API", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_FORECAST_API_URL", "https://api.fishingrpt.com");
    expect(isIndexableBuild()).toBe(true);
  });

  it("is false for staging and for demonstration data", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_ENV", "staging");
    vi.stubEnv("NEXT_PUBLIC_FORECAST_API_URL", "https://api.example.com");
    expect(isIndexableBuild()).toBe(false);
    vi.stubEnv("NEXT_PUBLIC_SITE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_FORECAST_API_URL", "");
    expect(isIndexableBuild()).toBe(false);
  });
});

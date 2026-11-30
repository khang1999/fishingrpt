import { afterEach, describe, expect, it, vi } from "vitest";

import { ARTICLES, listedArticles } from "./articles";

afterEach(() => vi.unstubAllEnvs());

describe("listedArticles", () => {
  it("lists drafts outside production", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_ENV", "staging");
    expect(listedArticles()).toHaveLength(ARTICLES.length);
  });

  it("hides drafts from an indexable production build", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_FORECAST_API_URL", "https://api.fishingrpt.com");
    expect(listedArticles().every((a) => a.status === "published")).toBe(true);
  });

  it("has unique slugs", () => {
    expect(new Set(ARTICLES.map((a) => a.slug)).size).toBe(ARTICLES.length);
  });
});

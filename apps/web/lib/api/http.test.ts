import { afterEach, describe, expect, it, vi } from "vitest";

import { ForecastRequestError } from "./client";
import { HttpForecastClient } from "./http";

afterEach(() => vi.unstubAllGlobals());

describe("HttpForecastClient", () => {
  it("joins the base URL without doubling slashes", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ status: "unavailable", reason: "x" })));
    vi.stubGlobal("fetch", fetchMock);
    const result = await new HttpForecastClient("https://api.example.com/").getTides("rudee-inlet");
    expect(fetchMock.mock.calls[0][0]).toBe("https://api.example.com/v1/locations/rudee-inlet/tides");
    expect(result.status).toBe("unavailable");
  });

  it("turns a failed response into a request error", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 502 })));
    await expect(new HttpForecastClient("https://api.example.com").getWater("rudee-inlet")).rejects.toBeInstanceOf(
      ForecastRequestError,
    );
  });
});

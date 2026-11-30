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

  const client = () =>
    new HttpForecastClient("https://api.example.com", { sleep: async () => {}, random: () => 0 });

  it("turns a failed response into a request error", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => new Response("", { status: 502 })));
    await expect(client().getWater("rudee-inlet")).rejects.toMatchObject({
      name: "ForecastRequestError",
      status: 502,
    });
  });

  it("tries again when the API is briefly overloaded", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("", { status: 503 }))
      .mockRejectedValueOnce(new TypeError("network"))
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: "unavailable", reason: "x" })));
    vi.stubGlobal("fetch", fetchMock);
    const result = await client().getTides("rudee-inlet");
    expect(result.status).toBe("unavailable");
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("gives up after three attempts", async () => {
    const fetchMock = vi.fn().mockImplementation(async () => new Response("", { status: 503 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(client().getTides("rudee-inlet")).rejects.toBeInstanceOf(ForecastRequestError);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("does not retry a missing location or a server fault", async () => {
    for (const status of [404, 500]) {
      const fetchMock = vi.fn().mockImplementation(async () => new Response("", { status }));
      vi.stubGlobal("fetch", fetchMock);
      await expect(client().getTides("nowhere")).rejects.toBeInstanceOf(ForecastRequestError);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    }
  });
});

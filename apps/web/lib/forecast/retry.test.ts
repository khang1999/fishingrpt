import { describe, expect, it, vi } from "vitest";

import { createLimiter, withRetry } from "./retry";

const options = { attempts: 4, baseDelayMs: 100, sleep: async () => {}, random: () => 0 };

describe("withRetry", () => {
  it("retries until the call succeeds", async () => {
    let calls = 0;
    const result = await withRetry(async () => {
      if (++calls < 3) throw new Error("503");
      return "ok";
    }, options);
    expect(result).toBe("ok");
    expect(calls).toBe(3);
  });

  it("rethrows the last error after the final attempt", async () => {
    let calls = 0;
    await expect(
      withRetry(async () => {
        throw new Error(`failure ${++calls}`);
      }, options),
    ).rejects.toThrow("failure 4");
  });

  it("rethrows at once when the error is not worth retrying", async () => {
    const fn = vi.fn().mockRejectedValue(new Error("not found"));
    await expect(
      withRetry(fn, { attempts: 5, baseDelayMs: 1, shouldRetry: () => false, sleep: async () => {} }),
    ).rejects.toThrow("not found");
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("doubles the delay between attempts", async () => {
    const delays: number[] = [];
    await withRetry(
      async () => {
        if (delays.length < 3) throw new Error("x");
      },
      { ...options, sleep: async (ms) => void delays.push(ms) },
    ).catch(() => {});
    expect(delays).toEqual([100, 200, 400]);
  });
});

describe("createLimiter", () => {
  it("never runs more than the limit at once", async () => {
    const run = createLimiter(2);
    let active = 0;
    let peak = 0;
    await Promise.all(
      Array.from({ length: 6 }, () =>
        run(async () => {
          peak = Math.max(peak, ++active);
          await new Promise((r) => setTimeout(r, 5));
          active--;
        }),
      ),
    );
    expect(peak).toBe(2);
  });
});

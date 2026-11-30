export interface RetryOptions {
  attempts: number;
  /** Delay before the second attempt; doubles each time, plus up to the same again as jitter. */
  baseDelayMs: number;
  /** Errors this returns false for are rethrown at once. Defaults to retrying every error. */
  shouldRetry?: (error: unknown) => boolean;
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
}

/** Runs `fn`, retrying when it throws. The last error is rethrown once attempts run out. */
export async function withRetry<T>(fn: () => Promise<T>, options: RetryOptions): Promise<T> {
  const {
    attempts,
    baseDelayMs,
    shouldRetry = () => true,
    sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
    random = Math.random,
  } = options;
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn();
    } catch (error) {
      if (attempt >= attempts || !shouldRetry(error)) throw error;
      const delay = baseDelayMs * 2 ** (attempt - 1);
      await sleep(delay + random() * delay);
    }
  }
}

/** Allows at most `limit` calls to run at once; the rest wait their turn. */
export function createLimiter(limit: number) {
  let active = 0;
  const waiting: (() => void)[] = [];
  return async function run<T>(fn: () => Promise<T>): Promise<T> {
    if (active >= limit) await new Promise<void>((resolve) => waiting.push(resolve));
    active++;
    try {
      return await fn();
    } finally {
      active--;
      waiting.shift()?.();
    }
  };
}
